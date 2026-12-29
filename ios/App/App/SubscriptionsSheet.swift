import Capacitor
import StoreKit

/// Apple's own sheet of subscriptions, over the app, where a membership is cancelled or changed:
/// `SubscriptionsSheet` for the web app (`src/app/shared/native/app-store.ts`). RevenueCat's plugin
/// has no way to open it.
@objc(SubscriptionsSheetPlugin)
public class SubscriptionsSheetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SubscriptionsSheetPlugin"
    public let jsName = "SubscriptionsSheet"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise)
    ]

    @objc func show(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else {
                call.reject("No window to show it over")
                return
            }
            do {
                try await StoreKit.AppStore.showManageSubscriptions(in: scene)
                call.resolve()
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }
}
