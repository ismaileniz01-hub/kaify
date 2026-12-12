import Capacitor
import UIKit

/// Switches the home-screen icon between the classic icon and the
/// alternates sold in the market. Each id maps to an AppIcon-<Name> set in
/// Assets.xcassets, listed in ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES.
@objc(AppIconPlugin)
public class AppIconPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppIconPlugin"
    public let jsName = "AppIcon"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isSupported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getCurrent", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setIcon", returnType: CAPPluginReturnPromise)
    ]

    private static let alternates: [String: String] = [
        "kai": "AppIcon-Kai",
        "alex": "AppIcon-Alex",
        "maya": "AppIcon-Maya",
        "leo": "AppIcon-Leo",
        "night": "AppIcon-Night",
        "gold": "AppIcon-Gold"
    ]

    private static func id(forIconName name: String?) -> String {
        guard let name = name else { return "classic" }
        return alternates.first { $0.value == name }?.key ?? "classic"
    }

    @objc func isSupported(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["value": UIApplication.shared.supportsAlternateIcons])
        }
    }

    @objc func getCurrent(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["value": AppIconPlugin.id(forIconName: UIApplication.shared.alternateIconName)])
        }
    }

    @objc func setIcon(_ call: CAPPluginCall) {
        guard let id = call.getString("name") else {
            call.reject("name is required")
            return
        }
        let target: String?
        if id == "classic" {
            target = nil
        } else if let name = AppIconPlugin.alternates[id] {
            target = name
        } else {
            call.reject("Unknown icon")
            return
        }
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons else {
                call.reject("Alternate icons are not supported", "UNAVAILABLE")
                return
            }
            if app.alternateIconName == target {
                call.resolve(["value": id])
                return
            }
            AppIconPlugin.apply(target, attempt: 0) { error in
                if let error = error {
                    call.reject(error.localizedDescription)
                } else {
                    call.resolve(["value": id])
                }
            }
        }
    }

    /// iOS refuses the change while a system sheet (for example the purchase
    /// confirmation) is still closing; wait a moment and try again.
    private static func apply(_ target: String?, attempt: Int, done: @escaping (Error?) -> Void) {
        UIApplication.shared.setAlternateIconName(target) { error in
            DispatchQueue.main.async {
                if error != nil && attempt < 2 {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                        apply(target, attempt: attempt + 1, done: done)
                    }
                } else {
                    done(error)
                }
            }
        }
    }
}
