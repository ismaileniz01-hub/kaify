import Foundation
import HealthKit
import Security

/// Background step sync with Apple Health (owner's pick 2c).
///
/// An HKObserverQuery with hourly background delivery wakes the app when new
/// steps reach Apple Health, also while it is closed. Each wake reads the last
/// 7 local days with HKStatisticsCollectionQuery (Apple removes duplicates
/// between iPhone and Watch) and posts them to Kaify with a device token that
/// can only upload step counts. The token lives in the Keychain; the
/// observer is registered in didFinishLaunching, as HealthKit requires.
final class HealthBackgroundSync {
    static let shared = HealthBackgroundSync()

    private static let endpoint = URL(string: "https://kaifyai.org/api/health/steps/background")!
    private static let userAgent = "KaifyNative HealthSync/1 (iOS)"
    private static let installedKey = "kaify.healthsync.installed"
    private static let maxDailySteps = 100_000
    /// The observer can fire on every new sample while the app is open.
    private static let minUploadGap: TimeInterval = 10 * 60

    private let store = HKHealthStore()
    private let queue = DispatchQueue(label: "org.kaifyai.app.healthsync")
    private var observer: HKObserverQuery?
    private var lastUpload: Date?
    private var uploading = false

    private var stepType: HKQuantityType? {
        HKQuantityType.quantityType(forIdentifier: .stepCount)
    }

    var isConfigured: Bool { HealthSyncKeychain.read() != nil }

    /// From didFinishLaunching. Keychain items survive a reinstall but
    /// UserDefaults do not, so a token left by an earlier install is dropped.
    func startIfConfigured() {
        guard UserDefaults.standard.bool(forKey: Self.installedKey) else {
            HealthSyncKeychain.delete()
            return
        }
        guard HKHealthStore.isHealthDataAvailable(), isConfigured else { return }
        start()
    }

    @discardableResult
    func configure(token: String) -> Bool {
        guard HKHealthStore.isHealthDataAvailable(), HealthSyncKeychain.save(token) else { return false }
        UserDefaults.standard.set(true, forKey: Self.installedKey)
        start()
        return true
    }

    func disable() {
        HealthSyncKeychain.delete()
        UserDefaults.standard.removeObject(forKey: Self.installedKey)
        queue.async {
            if let observer = self.observer {
                self.store.stop(observer)
                self.observer = nil
            }
            if let type = self.stepType {
                self.store.disableBackgroundDelivery(for: type) { _, _ in }
            }
        }
    }

    private func start() {
        queue.async {
            guard self.observer == nil, let type = self.stepType else { return }
            let query = HKObserverQuery(sampleType: type, predicate: nil) { [weak self] _, completion, error in
                guard let self = self, error == nil else {
                    completion()
                    return
                }
                self.syncNow(completion: completion)
            }
            self.observer = query
            self.store.execute(query)
            self.store.enableBackgroundDelivery(for: type, frequency: .hourly) { _, _ in }
        }
    }

    /// Reads and uploads; always calls `completion` (HealthKit backs off if not).
    func syncNow(completion: @escaping () -> Void) {
        queue.async {
            guard let token = HealthSyncKeychain.read() else {
                completion()
                return
            }
            if self.uploading {
                completion()
                return
            }
            if let last = self.lastUpload, Date().timeIntervalSince(last) < Self.minUploadGap {
                completion()
                return
            }
            self.uploading = true
            self.readDays { days in
                guard let days = days, !days.isEmpty else {
                    self.queue.async { self.uploading = false }
                    completion()
                    return
                }
                self.upload(token: token, days: days) { status in
                    self.queue.async {
                        self.uploading = false
                        if status == .ok { self.lastUpload = Date() }
                    }
                    if status == .unauthorized { self.disable() }
                    completion()
                }
            }
        }
    }

    private func readDays(completion: @escaping ([[String: Any]]?) -> Void) {
        guard let type = stepType else {
            completion(nil)
            return
        }
        let calendar = Calendar.current
        let timeZone = TimeZone.current
        let todayStart = calendar.startOfDay(for: Date())
        guard let start = calendar.date(byAdding: .day, value: -6, to: todayStart),
              let end = calendar.date(byAdding: .day, value: 1, to: todayStart) else {
            completion(nil)
            return
        }
        let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: [])
        var interval = DateComponents()
        interval.day = 1
        let query = HKStatisticsCollectionQuery(
            quantityType: type,
            quantitySamplePredicate: predicate,
            options: .cumulativeSum,
            anchorDate: todayStart,
            intervalComponents: interval
        )
        query.initialResultsHandler = { _, collection, error in
            // While the phone is locked HealthKit data is unreadable; try next wake.
            guard let collection = collection, error == nil else {
                completion(nil)
                return
            }
            let formatter = DateFormatter()
            formatter.calendar = Calendar(identifier: .gregorian)
            formatter.locale = Locale(identifier: "en_US_POSIX")
            formatter.timeZone = timeZone
            formatter.dateFormat = "yyyy-MM-dd"
            var days: [[String: Any]] = []
            collection.enumerateStatistics(from: start, to: end) { statistics, _ in
                let raw = statistics.sumQuantity()?.doubleValue(for: HKUnit.count()) ?? 0
                let steps = min(Self.maxDailySteps, max(0, Int(raw.rounded())))
                days.append([
                    "date": formatter.string(from: statistics.startDate),
                    "steps": steps,
                    "source": "healthkit",
                    "timeZone": timeZone.identifier
                ])
            }
            completion(days)
        }
        store.execute(query)
    }

    private enum UploadStatus { case ok, unauthorized, retry }

    private func upload(token: String, days: [[String: Any]], completion: @escaping (UploadStatus) -> Void) {
        guard let body = try? JSONSerialization.data(withJSONObject: ["entries": days]) else {
            completion(.ok)
            return
        }
        var request = URLRequest(url: Self.endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.httpMethod = "POST"
        request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(Self.userAgent, forHTTPHeaderField: "User-Agent")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        URLSession.shared.dataTask(with: request) { _, response, error in
            guard error == nil, let http = response as? HTTPURLResponse else {
                completion(.retry)
                return
            }
            switch http.statusCode {
            case 200..<300: completion(.ok)
            case 401, 403: completion(.unauthorized)
            case 408, 429, 500...: completion(.retry)
            default: completion(.ok)
            }
        }.resume()
    }
}

/// The device token in the Keychain, readable after the first unlock so a
/// background wake can use it. Never synced to iCloud.
enum HealthSyncKeychain {
    private static let service = "org.kaifyai.app.healthsync"
    private static let account = "token"

    private static var baseQuery: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
    }

    static func read() -> String? {
        var query = baseQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data,
              let token = String(data: data, encoding: .utf8),
              !token.isEmpty else { return nil }
        return token
    }

    @discardableResult
    static func save(_ token: String) -> Bool {
        delete()
        var query = baseQuery
        query[kSecValueData as String] = Data(token.utf8)
        query[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(query as CFDictionary, nil) == errSecSuccess
    }

    static func delete() {
        SecItemDelete(baseQuery as CFDictionary)
    }
}
