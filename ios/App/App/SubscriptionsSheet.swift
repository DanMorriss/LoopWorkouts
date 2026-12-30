import Capacitor
import StoreKit

/// Apple's own sheet of subscriptions, over the app, where a membership is cancelled or changed, and
/// whether the Apple Account has one: `SubscriptionsSheet` for the web app
/// (`src/app/shared/native/app-store.ts`). RevenueCat's plugin has no way to do either.
@objc(SubscriptionsSheetPlugin)
public class SubscriptionsSheetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SubscriptionsSheetPlugin"
    public let jsName = "SubscriptionsSheet"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "subscribed", returnType: CAPPluginReturnPromise)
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

    /// Whether a subscription to this app is running, cancelled or not, as this iPhone knows it.
    /// It only reads: nothing's restored, and nobody's asked to sign in to Apple.
    @objc func subscribed(_ call: CAPPluginCall) {
        Task {
            for await result in StoreKit.Transaction.currentEntitlements {
                if case .verified(let transaction) = result,
                   transaction.productType == .autoRenewable {
                    call.resolve(["subscribed": true])
                    return
                }
            }
            call.resolve(["subscribed": false])
        }
    }
}
