import Foundation
import MetricKit

/// Reports crashes and long freezes of the iPhone app.
///
/// MetricKit (part of iOS, no extra library) gives the app its own diagnostics
/// on the next launch. The essentials are posted to Kaify, which files them in
/// Sentry next to the web and Android errors. No user id or token is sent.
final class CrashReporter: NSObject, MXMetricManagerSubscriber {
    static let shared = CrashReporter()

    private static let endpoint = URL(string: "https://kaifyai.org/api/rum/native-crash")!
    private static let userAgent = "KaifyNative CrashReporter/1 (iOS)"
    private static let maxFrames = 60

    func start() {
        MXMetricManager.shared.add(self)
    }

    /// Daily performance metrics are not used.
    func didReceive(_ payloads: [MXMetricPayload]) {}

    func didReceive(_ payloads: [MXDiagnosticPayload]) {
        for payload in payloads {
            for crash in payload.crashDiagnostics ?? [] {
                var report = Self.report(kind: "crash", crash, stack: crash.callStackTree)
                if let type = crash.exceptionType { report["exceptionType"] = type.intValue }
                if let signal = crash.signal { report["signal"] = signal.intValue }
                if let reason = crash.terminationReason { report["terminationReason"] = String(reason.prefix(200)) }
                Self.send(report)
            }
            for hang in payload.hangDiagnostics ?? [] {
                Self.send(Self.report(kind: "hang", hang, stack: hang.callStackTree))
            }
        }
    }

    private static func report(kind: String, _ diagnostic: MXDiagnostic, stack: MXCallStackTree) -> [String: Any] {
        [
            "platform": "ios",
            "kind": kind,
            "appVersion": String(diagnostic.applicationVersion.prefix(40)),
            "buildVersion": String(diagnostic.metaData.applicationBuildVersion.prefix(40)),
            "osVersion": String(diagnostic.metaData.osVersion.prefix(80)),
            "deviceType": String(diagnostic.metaData.deviceType.prefix(80)),
            "frames": frames(of: stack)
        ]
    }

    /// Flattens the crashed thread to "binary+offset" lines, innermost first.
    private static func frames(of tree: MXCallStackTree) -> [String] {
        guard let root = try? JSONSerialization.jsonObject(with: tree.jsonRepresentation()) as? [String: Any],
              let stacks = root["callStacks"] as? [[String: Any]] else { return [] }
        let blamed = stacks.first { ($0["threadAttributed"] as? Bool) == true } ?? stacks.first
        var next = (blamed?["callStackRootFrames"] as? [[String: Any]])?.first
        var lines: [String] = []
        while let frame = next, lines.count < maxFrames {
            let binary = frame["binaryName"] as? String ?? "?"
            let offset = (frame["offsetIntoBinaryTextSegment"] as? NSNumber)?.stringValue ?? "?"
            lines.append(String("\(binary)+\(offset)".prefix(200)))
            next = (frame["subFrames"] as? [[String: Any]])?.first
        }
        return lines
    }

    private static func send(_ report: [String: Any]) {
        guard let body = try? JSONSerialization.data(withJSONObject: report) else { return }
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.httpMethod = "POST"
        request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: request).resume()
    }
}
