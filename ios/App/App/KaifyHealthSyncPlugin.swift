import Capacitor
import HealthKit
import UIKit

/// KaifyHealthSync (iOS): hands the background step-sync token to
/// HealthBackgroundSync. The Apple Health permission sheet itself is shown by
/// @capgo/capacitor-health from the Connect tap.
@objc(KaifyHealthSyncPlugin)
public class KaifyHealthSyncPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KaifyHealthSyncPlugin"
    public let jsName = "KaifyHealthSync"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestStepPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "permissionStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openInstall", returnType: CAPPluginReturnPromise)
    ]

    private static let tokenPattern = "^khs_[A-Za-z0-9_-]{43}$"

    /// HealthKit never reveals whether reading was allowed; the JS side
    /// shows the Apple Health sheet and does not rely on these values.
    private func permissionPayload() -> [String: Any] {
        let available = HKHealthStore.isHealthDataAvailable()
        return [
            "steps": available,
            "history": available,
            "background": available && HealthBackgroundSync.shared.isConfigured
        ]
    }

    @objc func requestStepPermissions(_ call: CAPPluginCall) {
        call.resolve(permissionPayload())
    }

    @objc func permissionStatus(_ call: CAPPluginCall) {
        call.resolve(permissionPayload())
    }

    @objc func configure(_ call: CAPPluginCall) {
        guard let token = call.getString("token"),
              token.range(of: Self.tokenPattern, options: .regularExpression) != nil else {
            call.reject("Invalid token")
            return
        }
        let ok = HealthBackgroundSync.shared.configure(token: token)
        call.resolve(["background": ok])
    }

    @objc func disable(_ call: CAPPluginCall) {
        HealthBackgroundSync.shared.disable()
        call.resolve()
    }

    @objc func status(_ call: CAPPluginCall) {
        let configured = HealthBackgroundSync.shared.isConfigured
        call.resolve(["configured": configured, "background": configured])
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let candidates = ["x-apple-health://", UIApplication.openSettingsURLString]
            for raw in candidates {
                if let url = URL(string: raw), UIApplication.shared.canOpenURL(url) {
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                    call.resolve()
                    return
                }
            }
            call.reject("No settings screen found")
        }
    }

    @objc func openInstall(_ call: CAPPluginCall) {
        call.reject("Not needed on iOS")
    }
}
