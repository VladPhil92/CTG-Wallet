import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?
    private var privacyCover: UIView?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    private func showPrivacyCover() {
        guard privacyCover == nil, let window = self.window else { return }

        let cover = UIView(frame: window.bounds)
        cover.backgroundColor = UIColor(red: 5.0 / 255.0, green: 5.0 / 255.0, blue: 5.0 / 255.0, alpha: 1.0)
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cover.isUserInteractionEnabled = false
        cover.accessibilityIdentifier = "ctg-wallet-privacy-cover"
        window.addSubview(cover)
        privacyCover = cover
    }

    private func hidePrivacyCover() {
        privacyCover?.removeFromSuperview()
        privacyCover = nil
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Hide balances, transaction details and signing summaries before iOS
        // captures the app-switcher snapshot.
        showPrivacyCover()
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        showPrivacyCover()
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Keep the cover in place until the application is actually active.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        hidePrivacyCover()
    }

    func applicationWillTerminate(_ application: UIApplication) {
        showPrivacyCover()
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}
