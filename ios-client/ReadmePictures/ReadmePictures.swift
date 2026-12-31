import XCTest

/// The iPhone pictures in README.md: the real app in the Simulator, signed in to a throwaway local server.
/// A screen that cannot be reached is a failure, and the others are still taken.
final class ReadmePictures: XCTestCase {
    private let app = XCUIApplication()
    private let given = ProcessInfo.processInfo.environment

    private func save(_ name: String) throws {
        Thread.sleep(forTimeInterval: 2)
        let folder = URL(fileURLWithPath: try XCTUnwrap(given["PICTURE_FOLDER"]))
        try XCUIScreen.main.screenshot().pngRepresentation.write(to: folder.appendingPathComponent(name + ".png"))
    }

    private func start() {
        app.launchArguments = ["-ewb.ios.theme.v1", "daylight"]
        app.launchEnvironment["WORKBENCH_SANDBOX_HOST"] = given["SANDBOX_HOST"] ?? ""
        app.launch()
    }

    private func button(_ words: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch
    }

    private func tap(_ element: XCUIElement, scrolling: Bool = false) {
        XCTAssertTrue(element.waitForExistence(timeout: 30), "Not on screen: \(element)")
        if scrolling { for _ in 0..<6 where !element.isHittable { app.swipeUp(velocity: .slow) } }
        element.tap()
    }

    private func dismissSavePassword() {
        let notNow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Not Now"]
        if notNow.waitForExistence(timeout: 6) { notNow.tap() }
        if app.buttons["Not Now"].exists { app.buttons["Not Now"].tap() }
    }

    func testPictures() throws {
        continueAfterFailure = true
        start()
        let name = app.textFields["Username"]
        XCTAssertTrue(name.waitForExistence(timeout: 60))
        try save("sign-in")
        name.tap()
        name.typeText(given["SAMPLE_USER"] ?? "")
        let secret = app.secureTextFields["Password"]
        secret.tap()
        secret.typeText((given["SAMPLE_PASSWORD"] ?? "") + "\n")
        let submit = app.buttons["Sign in to Workbench"]
        if submit.waitForExistence(timeout: 3), submit.isHittable, submit.isEnabled { submit.tap() }
        dismissSavePassword()
        let question = app.alerts["Share which tools you use?"]
        if question.waitForExistence(timeout: 40) {
            question.buttons["No"].tap()
            // The save-password sheet can take the first tap. Home is pictured only once the question has gone.
            if !question.waitForNonExistence(timeout: 5) { dismissSavePassword(); question.buttons["No"].tap() }
            XCTAssertTrue(question.waitForNonExistence(timeout: 10), "The usage question is still open")
        }
        XCTAssertTrue(app.staticTexts["Ready for the job?"].waitForExistence(timeout: 30))
        try save("home")

        let tabs = app.tabBars.buttons
        tap(tabs["Tools"])
        try save("tools")

        tap(tabs["Bender"])
        let offset = app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Obstruction offset · far bend critical")).firstMatch
        if offset.waitForExistence(timeout: 40) {
            for _ in 0..<6 where !offset.isHittable { app.swipeUp(velocity: .slow) }
            offset.tap()
            Thread.sleep(forTimeInterval: 2)
            try save("conduit-bending")
        } else { XCTFail("The bender did not open") }

        tap(tabs["Safety"])
        try save("safety")

        tap(tabs["Home"])
        tap(button("Size an electrical circuit"), scrolling: true)
        try save("circuit")
        app.navigationBars.buttons.firstMatch.tap()
        tap(button("Troubleshoot equipment"), scrolling: true)
        try save("troubleshooting")
    }
}
