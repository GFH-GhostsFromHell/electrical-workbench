import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

val releaseVersionName = providers.gradleProperty("releaseVersionName").orElse("0.1.0")
val releaseVersionCode = providers.gradleProperty("releaseVersionCode").orElse("1")
val updateChannel = providers.gradleProperty("updateChannel").orElse("development")
val productionPortalOrigin = "https://electricalworkbench.ca"
// Same service, used by versions before 0.1.759. Only work saved on the device under it is read.
val formerPortalOrigin = "https://remote-javafx-portal.onrender.com"
// The same production service answers at each of these, so none of them can be a sandbox.
val productionPortalHosts = setOf("electricalworkbench.ca", "www.electricalworkbench.ca", "remote-javafx-portal.onrender.com")
val sandboxPortalOrigin = providers.gradleProperty("sandboxPortalOrigin").orNull?.trimEnd('/')
sandboxPortalOrigin?.let { origin ->
    val uri = URI.create(origin)
    require(uri.scheme == "https" && uri.host != null &&
        !uri.host.endsWith(".") && uri.host.lowercase() !in productionPortalHosts &&
        uri.rawUserInfo == null && uri.rawPath.isNullOrEmpty() &&
        uri.rawQuery == null && uri.rawFragment == null) {
        "sandboxPortalOrigin must be a separate HTTPS origin"
    }
}
val playBillingSandboxOrigin = providers.gradleProperty("playBillingSandboxOrigin").orNull?.trimEnd('/')
playBillingSandboxOrigin?.let { origin ->
    val uri = URI.create(origin)
    require(uri.scheme == "https" && uri.host != null &&
        !uri.host.endsWith(".") && uri.host.lowercase() !in productionPortalHosts &&
        uri.rawUserInfo == null && uri.rawPath.isNullOrEmpty() &&
        uri.rawQuery == null && uri.rawFragment == null) {
        "playBillingSandboxOrigin must be a separate HTTPS origin"
    }
}
val enablePlayQa = providers.gradleProperty("enablePlayQa").orElse("false").get() == "true"
val androidKeystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
val offlineBenderAssets = tasks.register<Sync>("offlineBenderAssets") {
    from(rootProject.file("../portal/src/main/resources/static")) {
        // Every worksheet with a picture is packaged for both editions, so it opens without a connection.
        include(
            "worksheet-visuals.js", "electrician-calculator.html", "circuit-visual.html", "pull-box-calcs.html", "suggested-parts.js", "electrical-assistant-design-drafts.js",
            "conduit-fill.html", "electrical-assistant-fill-draft.js", "electrical-assistant-wire-groups.js", "box-fill.html", "box-fill-engine.js",
            "box-fill-field.js", "electrical-assistant-box-draft.js", "field-workflows.html", "field-workflow-engine.js", "field-workflow-ui.js",
            "field-workflow-return.js", "bend-calcs.html", "electrical-assistant-bend-draft.js", "bender-calibration.html", "bend-view-3d.js",
            "workbench-theme.js", "workbench-themes.css", "readable-daylight.css", "account-sync.js", "tool-directory.json",
            "cable-tray-planner.html", "cable-tray-math.js", "cable-tray-planner.js", "burial-depth.html", "burial-depth.js",
            "burial-depth-math.js", "underground-appendix.js", "strut-rack-builder.html", "strut-rack-builder.js", "strut-rack-math.js",
            "motor-starter-selector.html", "motor-drive-selector.js", "equipment-visual.js", "receptacle-planner.html", "installation-planner-math.js",
            "installation-planner-view.js", "termination-torque.html", "termination-torque.js", "existing-service-capacity.html", "industrial-commissioning.html",
            "industrial-commissioning-math.js", "overhead-layout.html", "overhead-layout.js", "overhead-layout-math.js", "project-calculation-records.js",
            "calculation-results.css", "wire-connector-selector.html", "wire-connector-selector.js", "offline-calculators.js", "calculators.html",
            "guided-calculators.html", "advanced-calculations.html", "power-design.html", "power-design.js", "power-design.css",
            "service-mast-planner.html", "soil-resistivity.html", "soil-resistivity.js", "field-suite.html", "circuit-sizing.html",
            "circuit-review-math.js", "circuit-project-print.js", "circuit-project-archive.js", "calculation-results.js", "calculation-status.js", "worksheet-actions.js",
            "electrical-assistant-transformer-apply.js",
            "app-output.js", "ai-assist.js", "calculation-flag.js", "ai-assist-engine.js", "ai-assist-tools.js", "ai-assist-workflows.js",
            "site-move.js", "one-line.html", "one-line.css", "one-line.js", "one-line-engine.js", "one-line-studies.js", "one-line-reports.js", "one-line-exchange.js","one-line-etap.js","one-line-panels.js","one-line-takeoff.js", "one-line-standby.js", "one-line-branch.js", "one-line-rules.js", "one-line-model.js", "one-line-schedule.js", "one-line-panel-designer.js", "one-line-panel-designer.css",
            "drawing-read.js", "drawing-read.css", "drawing-read-engine.js", "text-reader.js", "text-reader-core.js", "text-reader-english.js", "plan-takeoff.html", "plan-takeoff.css", "plan-takeoff.js", "plan-takeoff-engine.js", "plan-route.js", "plan-route-engine.js", "plan-route-3d.js", "plan-route-pdf.js", "plan-route-sample.js", "plan-route-walk.js", "plan-circuits.js", "one-line-plan.js", "pdf-reader.js", "pdf-reader-worker.js", "pdf-reader-jbig2.js", "pdf-reader-jpeg2000.js",
            "part-finder.html", "part-finder.js", "part-finder-engine.js", "barcode-reader-core.js", "utility-math.js", "utility-tools.js", "utility-tools.css", "conductor-weight.html", "sag-tension.html", "pole-guy.html", "grounding-bonding.html", "grounding-bonding.js", "grounding-math.js", "fire-alarm.html", "fire-alarm.js", "fire-alarm-math.js", "hardware-lookup.html", "hardware-lookup.js", "hardware-data.js", "hardware-art.js", "receptacle-selector.html", "receptacle-selector.js", "receptacle-data.js", "fuse-selector.html", "fuse-selector.js", "fuse-math.js", "device-viewer.js", "transformer-taps.html", "transformer-connections.html", "service-voltage.html", "unit-conversions.html", "unit-conversions.js", "power-quality.html", "power-quality.css", "power-quality.js",
            "calc-engine.js", "calc-modules.js", "complete-circuit.html", "complete-circuit.js", "splitter-planner.html", "splitter-planner.js", "splitter-link.js", "lighting-control.html", "lighting-control.js", "lighting-control-math.js", "lighting-control.css", "lighting-wiring.js", "relay-trainer.html", "relay-trainer.js", "relay-trainer-engine.js", "relay-trainer.css", "home-circuits.html", "home-circuits.js", "home-days/*.webp", "transformer-loads.html", "generator-install.html", "generator-install.js", "generator-install-engine.js", "transformer-install.html", "transformer-install-engine.js", "transformer-install.js", "transformer-loads.js", "calculation-report.html", "calculation-report.js", "saved-records.js", "saved-records.css", "worksheet-keep.js", "panel-load-balancing.html", "health-safety.html", "health-safety.js", "health-safety-math.js", "lightning.html", "lightning.js", "lightning-math.js", "equipment-checks.html", "equipment-checks.js", "worker-timesheets.html", "worker-timesheet.js"
        )
    }
    into(layout.buildDirectory.dir("generated/offlineBenderAssets"))
}

tasks.matching { it.name == "preBuild" }.configureEach { dependsOn(offlineBenderAssets) }

// The Android system the layout tests run on. Gradle downloads and caches it like any other dependency;
// left to itself, Robolectric fetches it again on every build and fails when the server is busy.
val androidTestSystem: Configuration by configurations.creating { isTransitive = false }
val androidTestRuntime = tasks.register<Sync>("androidTestRuntime") {
    from(androidTestSystem)
    into(layout.buildDirectory.dir("android-test-runtime"))
}

android {
    sourceSets.getByName("main").assets.srcDir(layout.buildDirectory.dir("generated/offlineBenderAssets").get().asFile)
    namespace = "com.gfh.electricalworkbench"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.gfh.electricalworkbench"
        minSdk = 26
        targetSdk = 36
        versionCode = releaseVersionCode.get().toInt()
        versionName = releaseVersionName.get()
        buildConfigField("String", "PORTAL_ORIGIN", "\"$productionPortalOrigin\"")
        buildConfigField("String", "FORMER_PORTAL_ORIGIN", "\"$formerPortalOrigin\"")
        buildConfigField("boolean", "PLAY_DISTRIBUTION", "false")
        buildConfigField("boolean", "PLAY_BILLING_SANDBOX", "false")
        buildConfigField("String", "UPDATE_CHANNEL", "\"${updateChannel.get()}\"")
    }

    if (!androidKeystorePath.isNullOrBlank()) {
        signingConfigs {
            create("release") {
                storeFile = file(androidKeystorePath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        getByName("debug") {
            sandboxPortalOrigin?.let { origin ->
                applicationIdSuffix = ".sandbox"
                buildConfigField("String", "PORTAL_ORIGIN", "\"$origin\"")
                buildConfigField("String", "FORMER_PORTAL_ORIGIN", "\"\"")
            }
        }
        getByName("release") {
            isMinifyEnabled = false
            if (!androidKeystorePath.isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
        create("playRelease") {
            initWith(getByName("release"))
            matchingFallbacks += listOf("release")
            buildConfigField("boolean", "PLAY_DISTRIBUTION", "true")
            buildConfigField("String", "UPDATE_CHANNEL", "\"play\"")
            manifestPlaceholders["playBillingSandbox"] = "false"
            manifestPlaceholders["playAppLabel"] = "Electrical Workbench"
            playBillingSandboxOrigin?.let { origin ->
                buildConfigField("String", "PORTAL_ORIGIN", "\"$origin\"")
                buildConfigField("String", "FORMER_PORTAL_ORIGIN", "\"\"")
                buildConfigField("boolean", "PLAY_BILLING_SANDBOX", "true")
                manifestPlaceholders["playBillingSandbox"] = "true"
                manifestPlaceholders["playAppLabel"] = "Electrical Workbench TEST"
                buildConfigField("String", "UPDATE_CHANNEL", "\"play-billing-sandbox\"")
            }
        }
        // Opt-in QA only: separate app ID, debug signing, isolated loopback backend.
        // Never publish this variant or use it with customer accounts.
        if (enablePlayQa) create("playQa") {
            initWith(getByName("playRelease"))
            isDebuggable = true
            signingConfig = signingConfigs.getByName("debug")
            applicationIdSuffix = ".playqa"
            matchingFallbacks += listOf("debug", "release")
            buildConfigField("String", "PORTAL_ORIGIN", "\"http://127.0.0.1:18080\"")
            buildConfigField("String", "FORMER_PORTAL_ORIGIN", "\"\"")
            buildConfigField("String", "UPDATE_CHANNEL", "\"play-qa\"")
            buildConfigField("boolean", "PLAY_BILLING_SANDBOX", "false")
        }
    }

    if (enablePlayQa) sourceSets.getByName("playQa") {
        assets.srcDir("src/playRelease/assets")
        res.srcDir("src/playRelease/res")
    }


    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all {
                it.testLogging { exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
                it.dependsOn(androidTestRuntime)
                it.systemProperty("robolectric.offline", "true")
                it.systemProperty("robolectric.dependency.dir", layout.buildDirectory.dir("android-test-runtime").get().asFile.path)
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources.excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
}

dependencies {
    add("playReleaseImplementation", "com.android.billingclient:billing:8.3.0")
    implementation("com.google.android.play:app-update:2.1.0")
    // Play app-update transitively pulls an old Fragment library; Activity Result requires 1.3+.
    implementation("androidx.fragment:fragment:1.8.9")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.compose.material3:material3:1.4.0")
    implementation("androidx.compose.material:material-icons-extended:1.7.8")
    implementation("androidx.compose.ui:ui:1.10.4")
    implementation("androidx.compose.ui:ui-tooling-preview:1.10.4")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.10.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.10.0")
    debugImplementation("androidx.compose.ui:ui-tooling:1.10.4")
    // The phone's own AI model for AI Assist. It is not used until the person turns it on.
    implementation("com.google.mlkit:genai-prompt:1.0.0")
    testImplementation("junit:junit:4.13.2")
    // Real Android text layout in unit tests, for labels that must not break or run off the screen.
    testImplementation("org.robolectric:robolectric:4.16")
    androidTestSystem("org.robolectric:android-all-instrumented:14-robolectric-10818077-i7")
    testImplementation("androidx.compose.ui:ui-test-junit4:1.10.4")
    debugImplementation("androidx.compose.ui:ui-test-manifest:1.10.4")
}
