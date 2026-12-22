import Capacitor
import UIKit

/// The app's bridge view controller: registers the plugins that live in this
/// project rather than in an npm package.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppIconPlugin())
        bridge?.registerPluginInstance(KaifyHealthSyncPlugin())
    }
}
