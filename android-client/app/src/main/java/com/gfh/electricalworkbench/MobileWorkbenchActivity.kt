package com.gfh.electricalworkbench

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.compose.setContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.HealthAndSafety
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.Base64

private const val MOBILE_PORTAL_URL = BuildConfig.PORTAL_ORIGIN
internal const val PLAY_ENGINEERING_PATH = "/engineering-power/play"
internal const val PLAY_RECORDS_PATH = "/play-native-records"
/** The worksheet file named by a route, without the question or tab it opens. */
internal fun localWorksheetPage(path: String) = path.substringBefore('#').substringBefore('?')
private const val PACKAGED_SIGN_IN_WAIT_MS = 4_000L
private fun isPortalAddress(uri: Uri) = Uri.parse(MOBILE_PORTAL_URL).let { uri.scheme == it.scheme && uri.host == it.host && uri.port == it.port }
internal val PLAY_LOCAL_WEB_PATHS = setOf("/bend-calcs.html", "/bender-calibration.html", "/conduit-fill.html", "/box-fill.html", "/field-workflows.html", "/pull-box-calcs.html", "/electrician-calculator.html", "/circuit-visual.html",
    "/burial-depth.html", "/strut-rack-builder.html", "/motor-starter-selector.html", "/receptacle-planner.html", "/hardware-lookup.html", "/receptacle-selector.html", "/part-finder.html",
    "/termination-torque.html", "/existing-service-capacity.html", "/industrial-commissioning.html", "/overhead-layout.html", "/wire-connector-selector.html", "/cable-tray-planner.html",
    "/calculators.html", "/guided-calculators.html", "/advanced-calculations.html", "/power-design.html", "/service-mast-planner.html", "/soil-resistivity.html",
    "/one-line.html", "/conductor-weight.html", "/sag-tension.html", "/pole-guy.html", "/grounding-bonding.html", "/splitter-planner.html", "/complete-circuit.html", "/home-circuits.html", "/lighting-control.html", "/relay-trainer.html", "/transformer-loads.html", "/generator-install.html", "/transformer-install.html", "/calculation-report.html", "/fire-alarm.html", "/fuse-selector.html", "/transformer-taps.html", "/transformer-connections.html", "/service-voltage.html", "/unit-conversions.html", "/power-quality.html", "/panel-load-balancing.html", "/health-safety.html", "/lightning.html", "/equipment-checks.html", "/circuit-sizing.html", "/field-suite.html", "/worker-timesheets.html", "/plan-takeoff.html")
/** The tasks on the shared project page that the Google Play edition lists. It has its own screens for the others. */
internal val PLAY_PROJECT_ROUTES = setOf("/field-suite.html#quote", "/field-suite.html#projects", "/field-suite.html#controls", "/field-suite.html#code", "/field-suite.html#blueprint")
/** Worksheets packaged in the direct-download edition. They open and calculate without a connection. */
/** The only outside addresses the packaged lightning tracker may read: three fixed public map services and the Natural Resources Canada place lookup, GET only. */
internal fun isLightningPicture(url: String, method: String) = method == "GET" &&
    (url.startsWith("https://geo.weather.gc.ca/geomet?") || url.startsWith("https://maps-cartes.services.geo.ca/server2_serveur2/rest/services/BaseMaps/CBMT_") ||
        url.startsWith("https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/") || url.startsWith("https://geolocator.api.geo.ca/?"))
internal val PACKAGED_PORTAL_PAGES = PLAY_LOCAL_WEB_PATHS
// These existing direct-download worksheets share the local asset origin. Other
// packaged worksheets use the portal origin to retain their account sync.
internal val DIRECT_LOCAL_WEB_PATHS = setOf("/bend-calcs.html", "/bender-calibration.html", "/conduit-fill.html", "/box-fill.html", "/field-workflows.html", "/pull-box-calcs.html", "/cable-tray-planner.html")
internal fun directWorksheetRoute(route: String): String? =
    route.takeIf { localWorksheetPage(it) in PACKAGED_PORTAL_PAGES }
/** Worksheet links that mean "back to the app": the worksheet closes and the app's own tool list shows. */
internal fun leavesWorksheet(path: String?, play: Boolean) = path in setOf("/start.html", "/calculator-center.html") || play && path == "/portal.html"
/** Tells app-output.js which worksheets this edition holds, so links to any other page are hidden instead of doing nothing. */
internal fun worksheetPagesScript() = PLAY_LOCAL_WEB_PATHS.joinToString(",", "window.EWBPages=[", "];") { "\"$it\"" }
internal const val REPORT_PATH = "/calculation-report.html"
/** The kinds of record the report reads. Hours, credentials and quiz results stay out of it. */
internal val REPORT_RECORDS = listOf("designReports", "projects", "estimates", "commissioning", "inspections", "nameplates", "materials", "unsafeConditions")
internal fun deviceRecordsScript(rows: (String) -> String): String {
    val all = REPORT_RECORDS.joinToString(",", "{", "}") { "\"$it\":" + rows(it) }
    // Line separators are not allowed in older scripts, and "</" would end one.
    val safe = all.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").replace("</", "<\\/")
    return "window.EWBDeviceRecords=$safe;window.dispatchEvent(new Event('ewb-device-records'));"
}
/** Destinations that never need a connection in this edition. */
internal fun opensOffline(destination: String, play: Boolean) =
    destination.startsWith("native:") || localWorksheetPage(destination) in (if (play) PLAY_LOCAL_WEB_PATHS else PACKAGED_PORTAL_PAGES) &&
        (!play || localWorksheetPage(destination) != "/field-suite.html" || destination in PLAY_PROJECT_ROUTES)
private const val UPDATE_CHECK_INTERVAL_MS = 30L * 60L * 1000L
private val MobileNavy get() = EWColors.background
private val MobileNavy2 get() = EWColors.raised
private val MobileSteel get() = EWColors.card
private val MobileCyan get() = EWColors.primary
private val MobileBlue get() = EWColors.secondary
private val MobileAmber get() = EWColors.warning
private val MobileText get() = EWColors.text
private val MobileMuted get() = EWColors.muted
private val MobileGood get() = EWColors.good

class MobileWorkbenchActivity : ComponentActivity() {
    private var playUpdates: PlayUpdateController? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        EWColors.load(this)
        // The normal Play variant alone checks Play updates. APK and test-sandbox behavior stays intact.
        if (BuildConfig.PLAY_DISTRIBUTION && BuildConfig.UPDATE_CHANNEL == "play") {
            playUpdates = PlayUpdateController(this).also { lifecycle.addObserver(it) }
        }
        setContent {
            MobileWorkbenchTheme {
                FullMobileWorkbench(playUpdates = playUpdates)
            }
        }
    }
}

internal data class MobileSession(
    val username: String,
    val password: String,
    val displayName: String,
    val email: String,
    val tier: String,
    val loginProvider: String,
    val featureCount: Int,
    val chatGptAllowed: Boolean = true
)

private enum class MobileTab { Home, Workbench, Safety, Assistant, ChatGPT, More, Profile }

@Composable
private fun MobileWorkbenchTheme(content: @Composable () -> Unit) {
    ElectricalUiTheme(content)
}

@Composable
private fun FullMobileWorkbench(playUpdates: PlayUpdateController?) {
    val context = LocalContext.current
    val restored = remember { RememberedMobileSession.restore(context) }
    var session by remember { mutableStateOf<MobileSession?>(restored) }
    var remembered by remember { mutableStateOf(restored != null) }
    var connectionStatus by remember { mutableStateOf(if(restored != null) "Saved sign-in · local tools ready" else "Sign in to use your tools") }
    var loggingIn by remember { mutableStateOf(false) }
    var loginError by remember { mutableStateOf<String?>(null) }
    var cloudOk by remember { mutableStateOf<Boolean?>(null) }
    var cloudStatus by remember { mutableStateOf("Checking cloud…") }
    // Saved, so the same place opens again if Android closes the app in the background.
    var tab by rememberSaveable { mutableStateOf(MobileTab.Home) }
    var webPath by rememberSaveable { mutableStateOf<String?>(null) }
    // A worksheet replaces the whole workspace. This keeps the workspace's search and scroll position until Back.
    val workspace = rememberSaveableStateHolder()
    val lifecycleOwner = LocalLifecycleOwner.current
    val updateScope = rememberCoroutineScope()
    var availableUpdate by remember { mutableStateOf<AndroidRelease?>(null) }
    var updateChecking by remember { mutableStateOf(false) }
    var updateStatus by remember { mutableStateOf("Automatic update checks start after sign-in.") }
    var lastUpdateCheckAt by remember { mutableLongStateOf(0L) }
    var dismissedUpdateVersion by remember { mutableStateOf<String?>(null) }

    fun checkUpdates(force: Boolean) {
        if (BuildConfig.PLAY_DISTRIBUTION) return
        if (session == null || updateChecking) return
        if (!hasUsableInternet(context)) {
            updateStatus = "No internet · installed tools remain available."
            return
        }
        val now = SystemClock.elapsedRealtime()
        if (!force && now - lastUpdateCheckAt < UPDATE_CHECK_INTERVAL_MS) return
        updateChecking = true
        if (force) updateStatus = "Checking for updates…"
        val userAtStart = session?.username
        updateScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching { AndroidUpdateClient.check() }
            }
            lastUpdateCheckAt = SystemClock.elapsedRealtime()
            updateChecking = false
            if (session?.username != userAtStart) return@launch
            result.fold(
                onSuccess = { release ->
                    if (compareVersions(release.version, BuildConfig.VERSION_NAME) > 0) {
                        availableUpdate = release
                        updateStatus = "Version ${release.version} is available on the ${release.channel} channel."
                    } else {
                        availableUpdate = null
                        updateStatus = "You're up to date · v${BuildConfig.VERSION_NAME}."
                    }
                },
                onFailure = {
                    updateStatus = "Update check unavailable. Your installed app still works; retry from Settings."
                }
            )
        }
    }

    // Check after successful sign-in, at regular intervals while visible,
    // and upon returning to the app if the last check is due.
    val latestUpdateCheck by rememberUpdatedState(newValue = { checkUpdates(false) })
    LaunchedEffect(session?.username, lifecycleOwner) {
        if (BuildConfig.PLAY_DISTRIBUTION || session == null) return@LaunchedEffect
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (isActive) {
                latestUpdateCheck()
                delay(UPDATE_CHECK_INTERVAL_MS)
            }
        }
    }

    // Restore local access immediately. Revalidate with the server when connectivity returns;
    // a cached profile alone never authorizes server operations.
    LaunchedEffect(session?.username, lifecycleOwner) {
        val account = session ?: return@LaunchedEffect
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            var nextValidation = 0L
            while (isActive && session?.username == account.username) {
                if (!hasUsableInternet(context)) {
                    connectionStatus = "Offline · local tools ready"
                    MobileAccountSync.waitForConnection()
                    nextValidation = 0L
                } else if (SystemClock.elapsedRealtime() >= nextValidation) {
                    connectionStatus = "Connecting · local tools ready"
                    val checked = withContext(Dispatchers.IO) {
                        runCatching {
                            val bootstrap = MobilePortalApi.authorizedGet("/api/client/bootstrap", account.username, account.password)
                            parseMobileSession(account.username, account.password, bootstrap)
                        }
                    }
                    if (session?.username != account.username || session?.password != account.password) return@repeatOnLifecycle
                    val failure = checked.exceptionOrNull()
                    if (failure is MobileAuthenticationRejected) {
                        RememberedMobileSession.clear(context)
                        remembered = false
                        MobileAccountSync.disconnect()
                        CookieManager.getInstance().removeAllCookies(null)
                        CookieManager.getInstance().flush()
                        webPath = null
                        loginError = "Your account needs a new sign-in. Local saved records have been kept."
                        session = null
                        tab = MobileTab.Home
                        return@repeatOnLifecycle
                    }
                    val verified = checked.getOrNull()
                    if (verified != null && verified.username == account.username) {
                        session = verified
                        remembered = RememberedMobileSession.save(context, verified)
                        MobileAccountSync.configure(verified.username, verified.password)
                        connectionStatus = "Online · account verified"
                        withContext(Dispatchers.IO) {
                            runCatching { MobileAccountSync.syncAll(context.applicationContext) }
                                .onFailure { MobileAccountSync.waitForConnection() }
                        }
                        nextValidation = SystemClock.elapsedRealtime() + 5L * 60L * 1000L
                    } else {
                        MobileAccountSync.waitForConnection()
                        connectionStatus = "Cloud unavailable · local tools ready"
                        nextValidation = SystemClock.elapsedRealtime() + 60_000L
                    }
                }
                delay(15_000L)
            }
        }
    }

    DisposableEffect(Unit) {
        Thread {
            val ok = hasUsableInternet(context) && runCatching { MobilePortalApi.health() }.getOrDefault(false)
            mobileMainThread {
                cloudOk = ok
                cloudStatus = if (ok) "Cloud connected" else "Cloud waking or unavailable"
            }
        }.start()
        onDispose { }
    }

    if (session == null) {
        // The password from the form, or this phone's own key after Google.
        fun signIn(account: () -> Pair<String, String>) {
            if (!hasUsableInternet(context)) {
                loginError = "Connect to the internet once to sign in on this device."
                return
            }
            loggingIn = true
            loginError = null
            Thread {
                try {
                    val (username, password) = account()
                    val bootstrap = MobilePortalApi.authorizedGet("/api/client/bootstrap", username, password)
                    val parsed = parseMobileSession(username, password, bootstrap)
                    mobileMainThread {
                        remembered = RememberedMobileSession.save(context, parsed)
                        session = parsed
                        connectionStatus = "Online · account verified"
                        MobileAccountSync.configure(parsed.username, password)
                        MobileAccountSync.schedule(context)
                        lastUpdateCheckAt = 0L
                        availableUpdate = null
                        dismissedUpdateVersion = null
                        loggingIn = false
                        webPath = null
                        tab = MobileTab.Home
                    }
                } catch (ex: Exception) {
                    mobileMainThread {
                        loggingIn = false
                        loginError = ex.message ?: "Sign-in failed"
                    }
                }
            }.start()
        }
        val fromGoogle = GoogleAppSignIn.answer
        LaunchedEffect(fromGoogle) {
            if (fromGoogle != null && !loggingIn) {
                GoogleAppSignIn.answer = null
                signIn { GoogleAppSignIn.exchange(fromGoogle) }
            }
        }
        MobileLoginScreen(loggingIn, loginError, cloudStatus, cloudOk, onGoogle = {
            loginError = when {
                !hasUsableInternet(context) -> "Connect to the internet once to sign in on this device."
                !GoogleAppSignIn.start(context) -> "No browser was found on this device. Sign in with your username and password."
                else -> null
            }
        }) { username, password -> signIn { username to password } }
        return
    }

    val active = session!!
    UsageQuestion()
    if (webPath != null) {
        if (BuildConfig.PLAY_DISTRIBUTION && webPath == PLAY_RECORDS_PATH) PlaySavedRecords(active.username) { webPath = null }
        else if (BuildConfig.PLAY_DISTRIBUTION && webPath == "/news.html") PlayElectricalNews { webPath = null }
        else MobileAuthenticatedWeb(active, webPath!!, onOpenPackaged = { webPath = it }) { webPath = null }
        return
    }

    workspace.SaveableStateProvider("workspace:" + active.username) { MobileShell(
        session = active,
        connectionStatus = connectionStatus,
        remembered = remembered,
        selected = tab,
        availableUpdate = availableUpdate,
        updateChecking = updateChecking,
        updateStatus = updateStatus,
        showUpdateBanner = availableUpdate?.version != dismissedUpdateVersion,
        playUpdates = playUpdates,
        onCheckUpdates = { if (BuildConfig.PLAY_DISTRIBUTION) playUpdates?.check(manual = true) else checkUpdates(true) },
        onReviewUpdate = {
            if (!BuildConfig.PLAY_DISTRIBUTION) context.startActivity(Intent(context, UpdateGateActivity::class.java)
                .putExtra(UPDATE_FROM_WORKSPACE, true))
        },
        onDismissUpdate = { dismissedUpdateVersion = availableUpdate?.version },
        onSelected = { tab = it },
        onOpenWeb = { path ->
            if (path.substringBefore('?').substringBefore('#') == "/troubleshooting-kb.html") {
                context.startActivity(Intent(context,FieldSizingActivity::class.java)
                    .putExtra("toolTab","Troubleshooting").putExtra("singleTool",true))
            } else if (BuildConfig.PLAY_DISTRIBUTION && path == "/account-records.html") webPath = PLAY_RECORDS_PATH
            else if (!BuildConfig.PLAY_DISTRIBUTION || opensOffline(path, play = true) || path == PLAY_ENGINEERING_PATH || path == PLAY_CONDUIT_ROUTE_PATH || path == "/news.html" || path == PLAY_RECORDS_PATH) webPath = path
            else android.widget.Toast.makeText(context, "This cloud worksheet is not available in this Play test build.", android.widget.Toast.LENGTH_LONG).show()
        },
        onLogout = {
            workspace.removeState("workspace:" + active.username)
            RememberedMobileSession.clear(context)
            GoogleAppSignIn.end(active.password)
            remembered = false
            connectionStatus = "Sign in to use your tools"
            CookieManager.getInstance().removeAllCookies(null)
            CookieManager.getInstance().flush()
            MobileAccountSync.disconnect()
            session = null
            availableUpdate = null
            dismissedUpdateVersion = null
            updateStatus = "Automatic update checks start after sign-in."
            tab = MobileTab.Home
        }
    ) }
}

@Composable
private fun MobileLoginScreen(
    loggingIn: Boolean,
    error: String?,
    cloudStatus: String,
    cloudOk: Boolean?,
    onGoogle: () -> Unit,
    onLogin: (String, String) -> Unit
) {
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val context = LocalContext.current
    val scroll = rememberScrollState()
    // A short phone gets closer spacing, so everything still fits without scrolling. Buttons stay 48 dp.
    val short = androidx.compose.ui.platform.LocalConfiguration.current.screenHeightDp < 700
    fun openAccount(tab: String) {
        context.startActivity(Intent(context, AccountAccessActivity::class.java).putExtra("tab", tab))
    }

    WorkbenchSignInTheme {
        val colors = MaterialTheme.colorScheme
        Box(
            Modifier.fillMaxSize().then(signInScene())
                .statusBarsPadding().navigationBarsPadding().imePadding()
                .padding(horizontal = 20.dp, vertical = if (short) 6.dp else 12.dp)
        ) {
            Column(
                // This is a single screen at normal portrait sizes. Scroll only when
                // content really exceeds the viewport (keyboard, large text, landscape or errors).
                modifier = Modifier.align(Alignment.Center).widthIn(max = 400.dp).fillMaxWidth()
                    .verticalScroll(scroll, enabled = scroll.maxValue > 0),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(if (short) 8.dp else 16.dp)
            ) {
                WorkbenchBrandHeader()
                Card(
                    colors = CardDefaults.cardColors(containerColor = colors.surface),
                    border = BorderStroke(2.dp, colors.primary),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(Modifier.padding(horizontal = 16.dp, vertical = if (short) 10.dp else 18.dp),
                        verticalArrangement = Arrangement.spacedBy(if (short) 3.dp else 8.dp)) {
                        Text("Sign in", color = colors.onSurface, fontSize = 24.sp,
                            lineHeight = 29.sp, fontWeight = FontWeight.Bold)
                        OutlinedTextField(value = username, onValueChange = { username = it },
                            label = { Text("Username") }, enabled = !loggingIn, singleLine = true,
                            shape = RoundedCornerShape(10.dp), colors = mobileLoginColors(),
                            modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = password, onValueChange = { password = it },
                            label = { Text("Password") }, visualTransformation = PasswordVisualTransformation(),
                            enabled = !loggingIn, singleLine = true, shape = RoundedCornerShape(10.dp),
                            colors = mobileLoginColors(), modifier = Modifier.fillMaxWidth())
                        if (!error.isNullOrBlank()) Text(error, color = colors.error, fontSize = 13.sp, lineHeight = 18.sp)
                        Button(
                            onClick = { onLogin(username.trim(), password) },
                            enabled = !loggingIn && username.isNotBlank() && password.isNotBlank(),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = colors.primary, contentColor = colors.onPrimary,
                                disabledContainerColor = colors.surfaceVariant,
                                disabledContentColor = colors.onSurfaceVariant
                            ),
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        ) {
                            if (loggingIn) {
                                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp,
                                    color = colors.onSurfaceVariant)
                                Spacer(Modifier.width(8.dp))
                                Text("Connecting…")
                            } else Text("Sign in to Workbench", fontWeight = FontWeight.SemiBold)
                        }
                        OutlinedButton(
                            onClick = onGoogle, enabled = !loggingIn, shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, colors.outline),
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        ) { Text("Continue with Google", fontWeight = FontWeight.SemiBold) }
                        // Keep all four recovery routes directly available, but remove
                        // the oversized secondary pills and unnecessary heading.
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            LoginAccountLink("Create account", Modifier.weight(1f)) { openAccount("signup") }
                            LoginAccountLink("Verify email", Modifier.weight(1f)) { openAccount("verify") }
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            LoginAccountLink("Reset password", Modifier.weight(1f)) { openAccount("forgot-password") }
                            LoginAccountLink("Find username", Modifier.weight(1f)) { openAccount("forgot-username") }
                        }
                        Text("Sign in once online for offline access. Sign out on shared devices.",
                            color = colors.onSurfaceVariant, fontSize = 12.sp, lineHeight = 16.sp)
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    val statusColor = when {
                        // Dark enough to read on the picture's trees and water.
                        cloudOk != true -> colors.onBackground
                        EWColors.dark -> Color(0xFF9DEABB)
                        EWColors.selectedTheme == "workshop" -> Color(0xFF0C4526)
                        else -> Color(0xFF0F4D27)
                    }
                    Icon(Icons.Default.CloudDone, null, tint = statusColor, modifier = Modifier.size(18.dp))
                    Text(cloudStatus, color = statusColor, fontSize = 12.sp, lineHeight = 16.sp)
                }
            }
        }
    }
}

@Composable
private fun LoginAccountLink(label: String, modifier: Modifier, onClick: () -> Unit) {
    TextButton(onClick = onClick, modifier = modifier.heightIn(min = 48.dp),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 2.dp, vertical = 4.dp)) {
        Text(label, fontSize = 13.sp, lineHeight = 16.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
    }
}

@Composable
private fun mobileLoginColors(): androidx.compose.material3.TextFieldColors {
    val colors = MaterialTheme.colorScheme
    return OutlinedTextFieldDefaults.colors(
        focusedTextColor = colors.onSurface,
        unfocusedTextColor = colors.onSurface,
        cursorColor = colors.primary,
        focusedBorderColor = colors.primary,
        unfocusedBorderColor = colors.outline,
        focusedLabelColor = colors.primary,
        unfocusedLabelColor = colors.onSurfaceVariant,
        focusedContainerColor = colors.surface,
        unfocusedContainerColor = colors.surface
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MobileShell(
    session: MobileSession,
    connectionStatus: String,
    remembered: Boolean,
    selected: MobileTab,
    availableUpdate: AndroidRelease?,
    updateChecking: Boolean,
    updateStatus: String,
    showUpdateBanner: Boolean,
    playUpdates: PlayUpdateController?,
    onCheckUpdates: () -> Unit,
    onReviewUpdate: () -> Unit,
    onDismissUpdate: () -> Unit,
    onSelected: (MobileTab) -> Unit,
    onOpenWeb: (String) -> Unit,
    onLogout: () -> Unit
) {
    var initialMoreArea by rememberSaveable { mutableStateOf(MoreArea.HUB) }
    // Home and Tools keep their search and scroll position while another tab is open.
    val tabs = rememberSaveableStateHolder()
    // The tab a tool was opened from, so Back returns there. The bottom bar starts afresh.
    var openedFrom by rememberSaveable { mutableStateOf<MobileTab?>(null) }
    val open: (MobileTab) -> Unit = { next -> openedFrom = selected; onSelected(next) }
    val choose: (MobileTab) -> Unit = { next -> openedFrom = null; onSelected(next) }
    val goBack: () -> Unit = { val from = openedFrom ?: MobileTab.Home; openedFrom = null; onSelected(from) }
    BackHandler(enabled = selected != MobileTab.Home, onBack = goBack)
    Scaffold(
        containerColor = MobileNavy,
        contentWindowInsets = WindowInsets.navigationBars,
        topBar = {
            TopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        WorkbenchBrandMark(Modifier.size(28.dp))
                        Spacer(Modifier.width(8.dp))
                        Column {
                            Text("Electrical Workbench", fontWeight = FontWeight.Bold, fontSize = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(connectionStatus, color = MobileMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                },
                actions = {
                    if (selected != MobileTab.Assistant && selected != MobileTab.ChatGPT) {
                        androidx.compose.material3.TextButton(onClick = { open(MobileTab.Assistant) },
                            modifier = Modifier.heightIn(min = 48.dp)) { Text("AI Assist") }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MobileSteel, titleContentColor = MobileText)
            )
        },
        bottomBar = {
            NavigationBar(containerColor = MobileSteel) {
                MobileTabItem(selected == MobileTab.Home, { choose(MobileTab.Home) }, Icons.Default.Dashboard, "Home", MobileCyan, MobileMuted)
                MobileTabItem(selected == MobileTab.Workbench, { choose(MobileTab.Workbench) }, Icons.Default.Calculate, "Tools", MobileCyan, MobileMuted)
                MobileTabItem(selected == MobileTab.Safety, { choose(MobileTab.Safety) }, Icons.Default.HealthAndSafety, "Safety", MobileCyan, MobileMuted)
                MobileTabItem(selected == MobileTab.More, { initialMoreArea = MoreArea.HUB; choose(MobileTab.More) }, Icons.Default.MoreHoriz, "More", MobileCyan, MobileMuted)
                MobileTabItem(selected == MobileTab.Profile, { choose(MobileTab.Profile) }, Icons.Default.Person, "Profile", MobileCyan, MobileMuted)
            }
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            if (playUpdates?.ui?.showBanner == true && selected != MobileTab.Profile) {
                PlayUpdateNotice(playUpdates, compact = true)
            }
            if (availableUpdate != null && showUpdateBanner) {
                MobileUpdateBanner(availableUpdate, onReviewUpdate, onDismissUpdate)
            }
            Box(Modifier.weight(1f).fillMaxWidth()) {
                when (selected) {
                    MobileTab.Home -> tabs.SaveableStateProvider("home") {
                        MobileHome(session, open, onOpenWeb) { area ->
                            initialMoreArea = area
                            open(MobileTab.More)
                        }
                    }
                    MobileTab.Workbench -> tabs.SaveableStateProvider("tools") {
                        MobileWorkbenchPage(
                            session.username, onOpenWeb,
                            onOpenMore = { area ->
                                initialMoreArea = area
                                open(MobileTab.More)
                            },
                            onOpenSafety = { open(MobileTab.Safety) }
                        )
                    }
                    MobileTab.Safety -> Column(Modifier.fillMaxSize()) {
                        Button(onClick = { onOpenWeb("/lightning.html?timer=app") }, modifier = Modifier.fillMaxWidth()) { Text("Lightning Tracker") }
                        Button(onClick = { onOpenWeb("/equipment-checks.html") }, modifier = Modifier.fillMaxWidth()) { Text("Equipment Pre-Use Checks") }
                        OutlinedButton(onClick = { onOpenWeb("/health-safety.html") }, modifier = Modifier.fillMaxWidth()) { Text("Working at Heights & Safety Tools") }
                        Box(Modifier.weight(1f).fillMaxWidth()) { SafetyWorkspaceScreen(session.username) }
                    }
                    MobileTab.Assistant -> MobileElectricalAssistant(session, onOpenWeb,
                        onOpenChat = { onSelected(MobileTab.ChatGPT) },
                        onClose = { onSelected(MobileTab.Home) })
                    MobileTab.ChatGPT -> {
                        BackHandler { onSelected(MobileTab.Assistant) }
                        AskChatGptWorkspace(session.username, onClose = { onSelected(MobileTab.Assistant) })
                    }
                    MobileTab.More -> MoreWorkspaceScreen(session.username, onOpenWeb, initialMoreArea,
                        if (openedFrom == null) null else goBack)
                    MobileTab.Profile -> MobileProfile(
                        session, connectionStatus, remembered, onOpenWeb, onLogout, availableUpdate,
                        updateChecking, updateStatus, onCheckUpdates, onReviewUpdate, playUpdates
                    )
                }
            }
        }
    }
}

@Composable
private fun PlayUpdateNotice(controller: PlayUpdateController, compact: Boolean) {
    val state = controller.ui
    val title = when (state.stage) {
        PlayUpdateStage.AVAILABLE, PlayUpdateStage.STORE_ONLY -> "Update available"
        PlayUpdateStage.PENDING -> "Preparing update"
        PlayUpdateStage.DOWNLOADING -> "Downloading update"
        PlayUpdateStage.READY -> "Update ready to install"
        PlayUpdateStage.INSTALLING -> "Installing update"
        PlayUpdateStage.CHECKING -> "Checking for updates"
        PlayUpdateStage.CURRENT -> "You're up to date"
        PlayUpdateStage.ERROR -> "Update check unavailable"
        PlayUpdateStage.IDLE -> "Google Play updates"
    }
    Column(
        modifier = if (compact) Modifier.fillMaxWidth().background(EWColors.raised)
            .padding(horizontal = 14.dp, vertical = 10.dp) else Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(title, modifier = Modifier.weight(1f), color = if (state.stage == PlayUpdateStage.ERROR) MobileAmber else MobileText,
                fontWeight = FontWeight.Bold, fontSize = 14.sp)
            if (state.version != null) Text("Build ${state.version}", color = MobileMuted, fontSize = 12.sp)
        }
        Text(state.message, color = MobileMuted, fontSize = 12.sp)
        if (state.stage == PlayUpdateStage.DOWNLOADING && state.percent != null) {
            LinearProgressIndicator(progress = { state.percent / 100f }, modifier = Modifier.fillMaxWidth())
            Text("${state.percent}%", color = MobileCyan, fontSize = 12.sp)
        } else if (state.stage in setOf(PlayUpdateStage.DOWNLOADING, PlayUpdateStage.PENDING,
                PlayUpdateStage.CHECKING, PlayUpdateStage.INSTALLING)) {
            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }
        when (state.stage) {
            PlayUpdateStage.AVAILABLE, PlayUpdateStage.STORE_ONLY -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = {
                    if (state.stage == PlayUpdateStage.AVAILABLE) controller.requestDownload() else controller.openStore()
                }, modifier = Modifier.weight(1f)) {
                    Text(if (state.stage == PlayUpdateStage.AVAILABLE) "Update" else "Open Play Store")
                }
                if (compact) OutlinedButton(onClick = controller::snooze, modifier = Modifier.weight(1f)) {
                    Text("Later")
                }
            }
            PlayUpdateStage.READY -> Button(onClick = controller::requestRestart, modifier = Modifier.fillMaxWidth()) {
                Text("Restart & install")
            }
            else -> Unit
        }
        if (!compact) {
            OutlinedButton(onClick = { controller.check(manual = true) },
                enabled = state.stage !in setOf(PlayUpdateStage.CHECKING, PlayUpdateStage.INSTALLING),
                modifier = Modifier.fillMaxWidth()) {
                Text("Check for updates")
            }
            OutlinedButton(onClick = controller::openStore, modifier = Modifier.fillMaxWidth()) {
                Text("Open Google Play")
            }
        }
    }
}

@Composable
private fun MobileUpdateBanner(
    release: AndroidRelease,
    onReview: () -> Unit,
    onDismiss: () -> Unit
) {
    Column(
        modifier = Modifier.fillMaxWidth()
            .background(EWColors.raised)
            .padding(horizontal = 14.dp, vertical = 9.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text("Update available · v${release.version}",
            color = MobileGood, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            Button(onClick=onReview,modifier=Modifier.weight(1f)){Text("View update")}
            OutlinedButton(onClick=onDismiss,modifier=Modifier.weight(1f)){Text("Later")}
        }
    }
}

@Composable
private fun MobileHome(
    session: MobileSession, onSelected: (MobileTab) -> Unit,
    onOpenWeb: (String) -> Unit, onOpenMore: (MoreArea) -> Unit
) {
    val context=LocalContext.current
    // Read again each time Home comes back to the front, so it holds the tool just closed.
    var resume by remember(session.username) { mutableStateOf(recentTasks(context,session.username,2)) }
    fun saved()=lastProject(MobileWorkspaceStore(context,session.username).records("projects"))
    var project by remember(session.username) { mutableStateOf(saved()) }
    val owner=LocalLifecycleOwner.current
    LaunchedEffect(session.username, owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { resume=recentTasks(context,session.username,2); project=saved() }
    }
    fun noted(id:String)=noteToolOpened(context,session.username,id)
    MWPage("Ready for the job?", "Choose a common task, or search all tools.", scene = true) {
        MWHubCard("Find any electrical tool", "Search bending, motors, transformers, relays and more", "search") {
            onSelected(MobileTab.Workbench)
        }
        // Two rows: the last tool and the last project, or two tools.
        if (resume.isNotEmpty() || project != null) {
            SectionLine("Pick up where you left off")
            resume.take(if (project == null) 2 else 1).forEach { task ->
                MWHubCard(task.title, task.detail, toolDrawing(task.id, task.group)) {
                    openMobileTask(context, session.username, task, onOpenWeb, onOpenMore) { onSelected(MobileTab.Safety) }
                }
            }
            project?.let { MWHubCard(it.name, it.detail(), "folder") { onOpenMore(MoreArea.PROJECTS) } }
        }
        SectionLine("Common jobs")
        MWHubCard("Bend conduit", "Tape marks, rotatable 3D preview and full bending instructions", "bend") {
            noted("conduit-marks")
            onOpenWeb("/bend-calcs.html")
        }
        MWHubCard("Size a circuit", "Ampacity, voltage drop and conductor review", "bolt") {
            noted("conductor-drop")
            context.startActivity(Intent(context,CircuitSizingActivity::class.java)
                .putExtra("accountUsername",session.username))
        }
        HomeButtons(
            "Box fill" to { noted("box-fill"); onOpenWeb("/box-fill.html") },
            "Conduit fill" to { noted("conduit-fill"); onOpenWeb("/conduit-fill.html") }
        )
        MWHubCard("Troubleshoot equipment", "Fault checks and work orders", "meter") {
            noted("fault")
            context.startActivity(Intent(context,FieldSizingActivity::class.java)
                .putExtra("toolTab","Troubleshooting").putExtra("singleTool",true))
        }
        OutlinedButton(onClick={onOpenWeb("/field-workflows.html")},modifier=Modifier.fillMaxWidth()){Text("Guided workflows (optional)")}
        HomeToday({ onOpenWeb("/news.html") }, { onOpenMore(MoreArea.LEARN) }, { onOpenWeb("/lightning.html") })
        SectionLine("Your work")
        HomeButtons(
            "Projects" to { onOpenMore(MoreArea.PROJECTS) },
            "Safety" to { onSelected(MobileTab.Safety) },
            "Testing & commissioning" to { onOpenMore(MoreArea.FIELD) },
            "Trade & career" to { onOpenMore(MoreArea.CAREER) }
        )
        Text("Check CEC/OESC rules and equipment ratings before installation.",
            color=MobileMuted,fontSize=12.sp)
    }
}

@Composable
private fun MobileWorkbenchPage(
    username: String, onOpenWeb: (String) -> Unit,
    onOpenMore: (MoreArea) -> Unit, onOpenSafety: () -> Unit
) {
    MobileToolFinder(username, onOpenWeb, onOpenMore, onOpenSafety)
}

@Composable
private fun MobileProfile(
    session: MobileSession,
    connectionStatus: String,
    remembered: Boolean,
    onOpenWeb: (String) -> Unit,
    onLogout: () -> Unit,
    availableUpdate: AndroidRelease?,
    checkingUpdates: Boolean,
    updateStatus: String,
    onCheckUpdates: () -> Unit,
    onReviewUpdate: () -> Unit,
    playUpdates: PlayUpdateController?
) {
    val context = LocalContext.current
    val deletionScope = rememberCoroutineScope()
    var confirmDeletion by remember(session.username) { mutableStateOf(false) }
    var deletionBusy by remember(session.username) { mutableStateOf(false) }
    var deletionStatus by remember(session.username) { mutableStateOf("") }
    if (confirmDeletion) {
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { confirmDeletion = false },
            title = { Text("Request account deletion?") },
            text = { Text("This submits a request to delete your account and associated server data. It does not immediately delete records or cancel a subscription. Save records you wish to keep before submitting.") },
            confirmButton = {
                Button(onClick = {
                    confirmDeletion = false
                    deletionBusy = true
                    deletionStatus = "Submitting request…"
                    deletionScope.launch {
                        val result = withContext(Dispatchers.IO) {
                            runCatching { MobilePortalApi.requestAccountDeletion(session.username, session.password) }
                        }
                        deletionStatus = result.getOrElse { "Request not recorded. Check your connection and sign-in, then retry." }
                        deletionBusy = false
                    }
                }) { Text("Submit request") }
            },
            dismissButton = { OutlinedButton(onClick = { confirmDeletion = false }) { Text("Cancel") } }
        )
    }
    MWPage("Profile & Settings", "Electrical Workbench account and app session.") {
        MWCard("Account") {
            Text(connectionStatus, color = MWMuted)
            Text(if (remembered) "Sign-in remembered on this device. Sign out to remove it." else "Secure sign-in storage unavailable. Another online sign-in may be required after closing the app.", color = if(remembered) MWMuted else EWColors.warning, fontSize = 12.sp)
            Text("Display name: ${session.displayName}", color = MWText)
            Text("Username: ${session.username}", color = MWText)
            Text("Email: ${session.email.ifBlank { "Not set" }}", color = MWText)
            Text("Subscription: ${session.tier.replace('_', ' ')}", color = MWText)
            Text("Sign-in method: ${session.loginProvider.ifBlank { "LOCAL" }}", color = MWText)
            Text("Cloud features: ${session.featureCount}", color = MWMuted)
        }
        val opensPage: (String) -> Boolean = { !BuildConfig.PLAY_DISTRIBUTION || isPlayTaskAvailable(it) }
        BusinessMembershipCard(session.username, session.password, session.tier, opensPage, onOpenWeb)
        if (session.tier == "TIER_4") BusinessTeamSummary(session.username, session.password, opensPage, onOpenWeb)
        MWCard("Account record synchronization") {
            Text("Cloud sync: " + MobileAccountSync.status, color = MWMuted, fontSize = 13.sp)
            Text("Projects, inspections, safety records, hours and bender profiles use the same signed-in account across devices. Offline changes remain on the phone until a successful sync.", color = MWMuted, fontSize = 12.sp)
            OutlinedButton(onClick = { MobileAccountSync.schedule(context) }, modifier = Modifier.fillMaxWidth()) {
                Text("Sync saved records now")
            }
            OutlinedButton(onClick = {
                val backup = MobileAccountSync.conflictExport(context, session.username)
                val share = Intent(Intent.ACTION_SEND).apply {
                    type = "application/json"
                    putExtra(Intent.EXTRA_TEXT, backup)
                }
                context.startActivity(Intent.createChooser(share, "Export sync conflict backups"))
            }, modifier = Modifier.fillMaxWidth()) {
                Text("Review / share sync conflict backups")
            }
            Button(onClick = { onOpenWeb(if (BuildConfig.PLAY_DISTRIBUTION) PLAY_RECORDS_PATH else "/field-suite.html#projects") }, modifier = Modifier.fillMaxWidth()) {
                Text(if (BuildConfig.PLAY_DISTRIBUTION) "Browse saved account records" else "Open shared project records")
            }
        }
        if (BuildConfig.PLAY_DISTRIBUTION) {
            MWCard("Android app updates") {
                Text("Installed: v${BuildConfig.VERSION_NAME} · build ${BuildConfig.VERSION_CODE}", color = MWText, fontSize = 13.sp)
                if (playUpdates != null) {
                    PlayUpdateNotice(playUpdates, compact = false)
                } else {
                    Text("Updates are managed by Google Play.", color = MWMuted, fontSize = 13.sp)
                }
            }
        } else MWCard("Android app updates") {
            Text("Installed: v${BuildConfig.VERSION_NAME} · ${BuildConfig.UPDATE_CHANNEL} channel",
                color = MWText, fontSize = 13.sp)
            Text(updateStatus, color = if (availableUpdate != null) MobileGood else MWMuted,
                fontSize = 13.sp)
            if (availableUpdate != null) {
                Button(onClick = onReviewUpdate, modifier = Modifier.fillMaxWidth()) {
                    Text("Review v${availableUpdate.version} update")
                }
            }
            OutlinedButton(
                onClick = onCheckUpdates,
                enabled = !checkingUpdates,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (checkingUpdates) "Checking…" else "Check for updates now")
            }
        }
        if (BuildConfig.PLAY_DISTRIBUTION) PlayBillingPanel(session)
        if (!BuildConfig.PLAY_DISTRIBUTION) Button(onClick = { onOpenWeb("/portal.html") }, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Default.Person, null)
            Spacer(Modifier.width(8.dp))
            Text("Profile, subscription & billing")
        }
        OutlinedButton(
            onClick = { context.startActivity(Intent(context, AccountAccessActivity::class.java).putExtra("tab", "forgot-password")) },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Account security & recovery")
        }
        if (BuildConfig.PLAY_DISTRIBUTION) {
            OutlinedButton(onClick = { openExternal(context, "$MOBILE_PORTAL_URL/privacy.html") }, modifier = Modifier.fillMaxWidth()) {
                Text("Privacy policy")
            }
            OutlinedButton(onClick = { confirmDeletion = true }, enabled = !deletionBusy, modifier = Modifier.fillMaxWidth()) {
                Text("Request account deletion")
            }
            OutlinedButton(onClick = {
                deletionBusy = true
                deletionStatus = "Checking request status…"
                deletionScope.launch {
                    val result = withContext(Dispatchers.IO) {
                        runCatching { MobilePortalApi.accountDeletionStatus(session.username, session.password) }
                    }
                    deletionStatus = result.getOrElse { "Unable to check request status. Retry online or contact support." }
                    deletionBusy = false
                }
            }, enabled = !deletionBusy, modifier = Modifier.fillMaxWidth()) {
                Text("Check deletion request status")
            }
            if (deletionStatus.isNotBlank()) Text(deletionStatus, color = MWMuted)
        }
        UsageCard()
        OutlinedButton(onClick = onLogout, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Default.Logout, null)
            Spacer(Modifier.width(8.dp))
            Text("Sign out")
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MobileAuthenticatedWeb(session: MobileSession, path: String, onOpenPackaged: (String) -> Unit, onClose: () -> Unit) {
    val offlineBender = if (BuildConfig.PLAY_DISTRIBUTION) localWorksheetPage(path) in PLAY_LOCAL_WEB_PATHS else localWorksheetPage(path) in DIRECT_LOCAL_WEB_PATHS
    // The packaged copy is shown at the portal address, so drafts and account projects keep working when online.
    val packaged = !BuildConfig.PLAY_DISTRIBUTION && !offlineBender && localWorksheetPage(path) in PACKAGED_PORTAL_PAGES
    val engineering = BuildConfig.PLAY_DISTRIBUTION && path == PLAY_ENGINEERING_PATH
    val conduitPlanner = path == PLAY_CONDUIT_ROUTE_PATH
    var engineeringPage by remember(path, session.username) { mutableStateOf<String?>(null) }
    val assetHost = remember(session.username) {
        if (BuildConfig.PLAY_DISTRIBUTION) {
            val digest = java.security.MessageDigest.getInstance("SHA-256").digest(session.username.toByteArray(Charsets.UTF_8))
            val label = digest.take(20).joinToString("") { "%02x".format(it) }
            "u-$label.appassets.androidplatform.net"
        } else "appassets.androidplatform.net"
    }
    val assetOrigin = "https://$assetHost"
    var cookie by remember(path, session.username) { mutableStateOf<String?>(null) }
    var error by remember(path, session.username) { mutableStateOf<String?>(null) }
    val context = LocalContext.current
    // Work saved under the former portal address is brought across before a page can save over it.
    var moving by remember { mutableStateOf(SiteMove.needed(context)) }
    LaunchedEffect(Unit) { if (moving) SiteMove.run(context) { moving = false } }
    val scope=rememberCoroutineScope()
    var samplePdf by remember(path,session.username){mutableStateOf<ByteArray?>(null)}
    var sampleLoading by remember(path,session.username){mutableStateOf(false)}
    var sampleAvailable by remember(path,session.username){mutableStateOf(false)}
    var plannerView by remember(path,session.username){mutableStateOf<WebView?>(null)}
    var conceptPdf by remember(path,session.username){mutableStateOf<ByteArray?>(null)}
    var conceptLoading by remember(path,session.username){mutableStateOf(false)}
    val saveConcept=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri ->
        val bytes=conceptPdf
        conceptPdf=null
        if(uri!=null && bytes!=null)scope.launch {
            val saved=withContext(Dispatchers.IO){runCatching {
                requireNotNull(context.contentResolver.openOutputStream(uri)).use { it.write(bytes) }
            }.isSuccess}
            android.widget.Toast.makeText(context,if(saved)"Workbench concept PDF saved" else "Unable to save PDF",android.widget.Toast.LENGTH_LONG).show()
        }
    }
    val saveSample=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri ->
        val bytes=samplePdf
        samplePdf=null
        if(uri!=null && bytes!=null)scope.launch {
            val saved=withContext(Dispatchers.IO){runCatching {
                requireNotNull(context.contentResolver.openOutputStream(uri)).use { it.write(bytes) }
            }.isSuccess}
            android.widget.Toast.makeText(context,if(saved)"Revit sample PDF saved" else "Unable to save PDF",android.widget.Toast.LENGTH_LONG).show()
        }
    }
    // Packaged worksheets can open and save files. Android asks the person to pick the file or folder every time.
    var chosenFile by remember(path,session.username){mutableStateOf<android.webkit.ValueCallback<Array<Uri>>?>(null)}
    var worksheetFile by remember(path,session.username){mutableStateOf<ByteArray?>(null)}
    val openWorksheetFile=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        chosenFile?.onReceiveValue(if(uri==null) null else arrayOf(uri))
        chosenFile=null
    }
    var cameraPhoto by remember(path,session.username){mutableStateOf<Uri?>(null)}
    val takeDrawingPhoto=rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken ->
        val photo=cameraPhoto
        cameraPhoto=null
        chosenFile?.onReceiveValue(if(taken && photo!=null) arrayOf(photo) else null)
        chosenFile=null
    }
    val saveWorksheetFile=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("*/*")) { uri ->
        val bytes=worksheetFile
        worksheetFile=null
        if(uri!=null && bytes!=null)scope.launch {
            val saved=withContext(Dispatchers.IO){runCatching {
                requireNotNull(context.contentResolver.openOutputStream(uri)).use { it.write(bytes) }
            }.isSuccess}
            android.widget.Toast.makeText(context,if(saved)"File saved" else "Unable to save the file",android.widget.Toast.LENGTH_LONG).show()
        }
    }
    BackHandler { onClose() }

    DisposableEffect(path, session.username) {
        if (packaged) {
            // Signing in is optional here: never hold up a packaged worksheet for a slow or missing connection.
            if (!hasUsableInternet(context)) cookie = "" else {
                Thread {
                    val sessionCookie = runCatching { MobilePortalApi.webSession(session.username, session.password) }.getOrDefault("")
                    mobileMainThread { if (cookie == null) cookie = sessionCookie }
                }.start()
                android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ if (cookie == null) cookie = "" }, PACKAGED_SIGN_IN_WAIT_MS)
            }
        } else if (!offlineBender && !hasUsableInternet(context)) {
            error = "This cloud tool requires internet. Return to the tools list to use local calculators."
        } else if (engineering) Thread {
            try {
                val html = MobilePortalApi.authorizedGet(PLAY_ENGINEERING_PATH, session.username, session.password, "text/html")
                mobileMainThread { engineeringPage = html }
            } catch (ex: MobileAuthenticationRejected) {
                mobileMainThread { error = "This account does not have access to Engineering Power Systems." }
            } catch (ex: Exception) {
                mobileMainThread { error = "Unable to load Engineering Power Systems. Check your connection and retry." }
            }
        }.start() else if (!offlineBender) Thread {
            try {
                val sessionCookie = MobilePortalApi.webSession(session.username, session.password)
                mobileMainThread { cookie = sessionCookie }
            } catch (ex: Exception) {
                mobileMainThread { error = ex.message ?: "Unable to open workspace" }
            }
        }.start()
        onDispose { }
    }

    Scaffold(
        containerColor = MobileNavy,
        topBar = {
            TopAppBar(
                title = { Text(if(conduitPlanner) "Conduit planner" else "Electrical Workbench", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                actions={
                    if(conduitPlanner) OutlinedButton(enabled=!conceptLoading && conceptPdf==null && plannerView!=null && cookie!=null && error==null,onClick={
                        val view=plannerView
                        val url=view?.url
                        if(view!=null && url!=null && isConduitPlannerNavigation(url,MOBILE_PORTAL_URL)){
                            conceptLoading=true
                            view.evaluateJavascript("typeof window.EWBCurrentConceptPdf === 'function' ? window.EWBCurrentConceptPdf() : null") { value ->
                                conceptLoading=false
                                if(plannerView===view && view.url==url){
                                    val bytes=runCatching {
                                        require(value.length<=699060)
                                        val encoded=org.json.JSONTokener(value).nextValue() as String
                                        val data=android.util.Base64.decode(encoded,android.util.Base64.DEFAULT)
                                        require(data.size in 20..524288)
                                        require(data.copyOfRange(0,8).toString(Charsets.US_ASCII)=="%PDF-1.4")
                                        require(data.copyOfRange(data.size-6,data.size).toString(Charsets.US_ASCII)=="%%EOF\n")
                                        data
                                    }.getOrNull()
                                    if(bytes==null)android.widget.Toast.makeText(context,"Generate a current concept route first.",android.widget.Toast.LENGTH_LONG).show()
                                    else {conceptPdf=bytes;saveConcept.launch("workbench-conduit-concept.pdf")}
                                }
                            }
                        }
                    }){Text("Save plan")}
                    if(conduitPlanner && sampleAvailable) OutlinedButton(enabled=!sampleLoading && cookie!=null && error==null,onClick={
                        scope.launch {
                            sampleLoading=true
                            try {
                                samplePdf=withContext(Dispatchers.IO){MobilePortalApi.revitSamplePdf(session.username,session.password)}
                                saveSample.launch("automatic-hallway-revit.pdf")
                            } catch(ex:Exception){
                                samplePdf=null
                                android.widget.Toast.makeText(context,"Sample unavailable. Verify Tier 4 access and connection.",android.widget.Toast.LENGTH_LONG).show()
                            } finally {sampleLoading=false}
                        }
                    }){Text("Sample PDF")}
                },
                navigationIcon = { OutlinedButton(onClick = onClose, modifier = Modifier.padding(start = 6.dp)) { Text("Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MobileSteel, titleContentColor = MobileText)
            )
        }
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when {
                error != null -> Column(Modifier.align(Alignment.Center).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("Could not open workspace", fontWeight = FontWeight.Bold)
                    Text(error.orEmpty(), color = MobileMuted)
                    OutlinedButton(onClick = onClose) { Text("Return to app") }
                }
                moving || cookie == null && engineeringPage == null && !offlineBender -> Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator(color = MobileCyan)
                    Text("Opening secure workspace…", color = MobileMuted)
                }
                else -> key(cookie, path) {
                    val webView = remember {
                        WebView(context).apply {
                            fillsScreen()
                            // Match the portal's navy surfaces so Android never flashes
                            // a white WebView background while pages load or scroll.
                            setBackgroundColor(EWColors.background.toArgb())
                            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
                                // Use each page's authored colours, not algorithmic inversion.
                                settings.setAlgorithmicDarkeningAllowed(false)
                            }
                            settings.blockNetworkLoads = engineering
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            if (packaged) settings.userAgentString = settings.userAgentString + " ElectricalWorkbenchApp/Android"
                            settings.allowFileAccess = false
                            settings.allowContentAccess = false
                            settings.cacheMode = WebSettings.LOAD_NO_CACHE
                            settings.textZoom = 105
                            CookieManager.getInstance().setAcceptCookie(true)
                            CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
                            if (packaged || offlineBender || conduitPlanner) {
                                webChromeClient = object : android.webkit.WebChromeClient() {
                                    override fun onShowFileChooser(view: WebView?, callback: android.webkit.ValueCallback<Array<Uri>>?, params: FileChooserParams?): Boolean {
                                        chosenFile?.onReceiveValue(null)
                                        chosenFile = callback
                                        if (params?.isCaptureEnabled == true) {
                                            // The phone's own camera app takes the picture, so this app needs no camera permission.
                                            val photo = runCatching { newDrawingPhoto(context) }.getOrNull()
                                            if (photo != null && runCatching { cameraPhoto = photo; takeDrawingPhoto.launch(photo) }.isSuccess) return true
                                            cameraPhoto = null
                                        }
                                        val kinds = if (conduitPlanner) arrayOf("application/pdf", "image/png", "image/jpeg", "image/webp") else arrayOf("*/*")
                                        return runCatching { openWorksheetFile.launch(kinds) }.onFailure { chosenFile = null; callback?.onReceiveValue(null) }.isSuccess
                                    }
                                }
                            }
                            if (packaged || offlineBender) {
                                val worksheet = this
                                // The Google Play edition opens only the reference sites the worksheets link to.
                                val mayOpen: (String) -> Boolean = if (BuildConfig.PLAY_DISTRIBUTION) ::isWorksheetReferenceSite else ::isWorksheetWebsite
                                val openWebsite: (String) -> Unit = { address ->
                                    mobileMainThread { runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(address))) } }
                                }
                                addJavascriptInterface(WorksheetFiles(onPrint = { name -> mobileMainThread { printWorksheet(worksheet, name) } }, mayOpen = mayOpen, onOpen = openWebsite) { name, bytes ->
                                    mobileMainThread {
                                        worksheetFile = bytes
                                        if (runCatching { saveWorksheetFile.launch(name) }.isFailure) worksheetFile = null
                                    }
                                }, "EWBFiles")
                                val assist = AssistBridge(worksheet, session.username, session.chatGptAllowed) { address ->
                                    val page = Uri.parse(address.orEmpty())
                                    page.scheme == "https" && if (packaged) isPortalAddress(page) && page.path in PACKAGED_PORTAL_PAGES
                                    else page.host == assetHost && page.port == -1 && page.path in (if (BuildConfig.PLAY_DISTRIBUTION) PLAY_LOCAL_WEB_PATHS else DIRECT_LOCAL_WEB_PATHS)
                                }
                                addJavascriptInterface(assist, "EWBAssistNative")
                                tag = assist
                                // Only the Google Play edition gives each account its own page storage.
                                if (BuildConfig.PLAY_DISTRIBUTION && offlineBender) addJavascriptInterface(
                                    WorksheetAccount(session.username, onSaved = { MobileAccountSync.schedule(context) }) { script ->
                                        mobileMainThread { runCatching { worksheet.evaluateJavascript(script, null) } }
                                    }, "EWBAccount")
                            }
                            if (packaged || offlineBender || engineering) {
                                val page = this
                                addJavascriptInterface(TicketBridge { raw -> CalculationTickets.file(context, raw, session) { answer -> page.evaluateJavascript(ticketAnswerScript(raw, answer), null) } }, "EWBTickets")
                            }
                            webViewClient = object : WebViewClient() {
                                @Volatile private var packagedPageOpen = false
                                private fun worksheetAsset(file: String): android.webkit.WebResourceResponse? {
                                    if (file.isEmpty() || '/' in file) return null
                                    if (file in PLAN_ROUTE_FILES && !planRoutesOpen(session.tier)) return android.webkit.WebResourceResponse("text/plain", "UTF-8", 403, "Tier 3", emptyMap(), "Tier 3".byteInputStream())
                                    val mime = when (file.substringAfterLast('.')) { "html" -> "text/html"; "css" -> "text/css"; "js" -> "application/javascript"; "json" -> "application/json"; else -> return null }
                                    return runCatching { context.assets.open(file) }.getOrNull()?.let { android.webkit.WebResourceResponse(mime, "UTF-8", it) }
                                }
                                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): android.webkit.WebResourceResponse? {
                                    val uri = request?.url ?: return null
                                    if (packaged) {
                                        if (request.method != "GET" || !isPortalAddress(uri)) return null
                                        val file = uri.path.orEmpty().removePrefix("/")
                                        if (request.isForMainFrame) packagedPageOpen = "/$file" in PACKAGED_PORTAL_PAGES
                                        // Files of a page that is not packaged must come from the portal, so versions never mix.
                                        return if (packagedPageOpen) worksheetAsset(file) else null
                                    }
                                    if(conduitPlanner){
                                        return if(isConduitPlannerRequest(uri.toString(),request.method,MOBILE_PORTAL_URL)) null
                                        else android.webkit.WebResourceResponse("text/plain","UTF-8",403,"Blocked",emptyMap(),"Blocked".byteInputStream())
                                    }
                                    // The lightning tracker reads public government map pictures. Nothing else may leave the packaged pages.
                                    if (offlineBender && isLightningPicture(uri.toString(), request.method) && localWorksheetPage(path) == "/lightning.html") return null
                                    if (BuildConfig.PLAY_DISTRIBUTION && (uri.scheme != "https" || uri.host != assetHost || uri.port != -1)) return android.webkit.WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(), "Blocked".byteInputStream())
                                    if (!offlineBender || uri.host != assetHost) return null
                                    val file = uri.path.orEmpty().removePrefix("/")
                                    if (BuildConfig.PLAY_DISTRIBUTION && file.endsWith(".html") && uri.path !in PLAY_LOCAL_WEB_PATHS) {
                                        return android.webkit.WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(), null)
                                    }
                                    val mime = when (file.substringAfterLast('.')) {
                                        "html" -> "text/html"
                                        "css" -> "text/css"
                                        "js" -> "application/javascript"
                                        else -> "text/plain"
                                    }
                                    val stream = if ('/' !in file) runCatching { context.assets.open(file) }.getOrNull() else null
                                    return if (stream != null) android.webkit.WebResourceResponse(mime, "UTF-8", stream)
                                    else android.webkit.WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), null)
                                }

                                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                                    val url = request?.url?.toString() ?: return false
                                    if (engineering) return true
                                    // The app's own tool list is the way back from a packaged worksheet.
                                    if ((packaged || offlineBender) && request.isForMainFrame && request.url?.host in setOf(assetHost, Uri.parse(MOBILE_PORTAL_URL).host) &&
                                        leavesWorksheet(request.url?.path, BuildConfig.PLAY_DISTRIBUTION)) { onClose(); return true }
                                    if (conduitPlanner) return !isConduitPlannerNavigation(url,MOBILE_PORTAL_URL)
                                    if (BuildConfig.PLAY_DISTRIBUTION) {
                                        val uri = request?.url ?: return true
                                        return uri.scheme != "https" || uri.host != assetHost || uri.port != -1 || uri.path !in PLAY_LOCAL_WEB_PATHS
                                    }
                                    if (offlineBender && request.isForMainFrame && url.startsWith("$assetOrigin/")) {
                                        // Retain the exact query and fragment (calculator tabs and draft links).
                                        // Keep local worksheets together; restart a portal-origin packaged tool
                                        // through the app shell, not an external browser that requires internet.
                                        val route = url.removePrefix(assetOrigin)
                                        if (localWorksheetPage(route) in DIRECT_LOCAL_WEB_PATHS) return false
                                        val packagedRoute = directWorksheetRoute(route)
                                        if (packagedRoute != null) {
                                            onOpenPackaged(packagedRoute)
                                        } else {
                                            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(MOBILE_PORTAL_URL + route))) }
                                        }
                                        return true
                                    }
                                    return if (isPortalUrl(url)) false else {
                                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                                        true
                                    }
                                }

                                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                                    super.onPageStarted(view,url,favicon)
                                    if(conduitPlanner) sampleAvailable=false
                                }

                                override fun onPageFinished(view: WebView?, url: String?) {
                                    super.onPageFinished(view, url)
                                    view?.let(::applyMobileWebStyle)
                                    if (packaged || offlineBender) runCatching { context.assets.open("app-output.js").bufferedReader().use { it.readText() } }
                                        .onSuccess { view?.evaluateJavascript(if (BuildConfig.PLAY_DISTRIBUTION) worksheetPagesScript() + it else it, null) }
                                    // This page arrives without its script files, so the report button is added from the app.
                                    if (engineering) runCatching { context.assets.open("calculation-flag.js").bufferedReader().use { it.readText() } }
                                        .onSuccess { view?.evaluateJavascript("window.EWBFlagPage='/engineering-power.html';$it", null) }
                                    // The report also lists records saved in the app's own screens. They go to this packaged page only.
                                    if ((packaged || offlineBender) && Uri.parse(url.orEmpty()).path == REPORT_PATH) {
                                        val store = MobileWorkspaceStore(context, session.username)
                                        view?.evaluateJavascript(deviceRecordsScript { org.json.JSONArray(store.records(it)).toString() }, null)
                                    }
                                    // Read the exact authenticated planner page's server-rendered availability marker.
                                    // No new network allowlist entry or JavaScript bridge; download rechecks authorization.
                                    if(conduitPlanner && view!=null && url!=null && isConduitPlannerNavigation(url,MOBILE_PORTAL_URL)){
                                        view.evaluateJavascript("document.body && document.body.dataset.revitSample === 'enabled'") { value ->
                                            if(view.url==url) sampleAvailable=value=="true"
                                        }
                                    }
                                }
                            }
                        }
                    }
                    DisposableEffect(webView) {
                        if(conduitPlanner)plannerView=webView
                        if (engineering) {
                            webView.loadDataWithBaseURL(null, engineeringPage!!, "text/html", "UTF-8", null)
                        } else if (offlineBender) {
                            webView.loadUrl(assetOrigin + path)
                        } else {
                            if (!cookie.isNullOrEmpty()) CookieManager.getInstance().setCookie(MOBILE_PORTAL_URL, cookie)
                            CookieManager.getInstance().flush()
                            webView.loadUrl(MOBILE_PORTAL_URL + path + if(conduitPlanner) "?$CONDUIT_PAGE_QUERY" else "")
                        }
                        onDispose { if(plannerView===webView)plannerView=null;(webView.tag as? AssistBridge)?.close();webView.stopLoading(); webView.destroy() }
                    }
                    AndroidView(factory = { webView }, modifier = Modifier.fillMaxSize())
                }
            }
        }
    }
}

private fun parseMobileSession(username: String, password: String, body: String): MobileSession {
    val root = JSONObject(body)
    val user = root.getJSONObject("user")
    require(user.optString("username").isNotBlank()) { "Invalid authenticated account response" }
    val features = root.optJSONObject("features")
    return MobileSession(
        username = user.optString("username", username),
        password = password,
        displayName = user.optString("displayName", username).ifBlank { username },
        email = user.optString("email", ""),
        tier = user.optString("subscriptionTier", "TIER_1"),
        loginProvider = user.optString("loginProvider", "LOCAL"),
        featureCount = features?.length() ?: 0,
        chatGptAllowed = chatGptAllowed(features)
    )
}

/** The administrator's Ask ChatGPT switch for this person. It is on unless the portal says otherwise. */
internal fun chatGptAllowed(features: JSONObject?): Boolean = features?.optBoolean("ASK_CHATGPT", true) ?: true


internal data class MobileAssistantTarget(val title:String,val sourcePath:String,val destination:String)
private val mobileAssistantTargets=mapOf(
    "conduit-marks" to MobileAssistantTarget("Bend conduit","/bend-calcs.html","/bend-calcs.html"),
    "calc-box-fill" to MobileAssistantTarget("Box fill","/box-fill.html","/box-fill.html"),
    "calc-conduit-fill" to MobileAssistantTarget("Conduit fill","/conduit-fill.html","/conduit-fill.html"),
    "pull-box" to MobileAssistantTarget("Size a pull box","/pull-box-calcs.html","/pull-box-calcs.html"),
    "calc-voltage" to MobileAssistantTarget("Size a circuit","/circuit-sizing.html","/circuit-sizing.html"),
    "calc-transformer" to MobileAssistantTarget("Transformer sizing","/guided-calculators.html?tool=xfmr","/guided-calculators.html?tool=xfmr"),
    "calc-drives" to MobileAssistantTarget("Motor starter / VFD","/motor-starter-selector.html","/motor-starter-selector.html"),
    "calc-existing-service-capacity" to MobileAssistantTarget("Service capacity","/existing-service-capacity.html","/existing-service-capacity.html"),
    "guided-workflows" to MobileAssistantTarget("Guided workflows","/field-workflows.html","/field-workflows.html")
)
internal fun mobileAssistantTarget(id:String,path:String):MobileAssistantTarget? =
    mobileAssistantTargets[id]?.takeIf{it.sourcePath==path}
private data class MobileAssistantSuggestion(val target:MobileAssistantTarget,val reason:String)
private data class MobileAssistantResponse(val message:String,val suggestions:List<MobileAssistantSuggestion>)

@Composable
private fun MobileElectricalAssistant(session:MobileSession,onOpenWeb:(String)->Unit,onOpenChat:()->Unit,onClose:()->Unit){
    val scope=rememberCoroutineScope()
    var task by remember(session.username){mutableStateOf("")}
    var busy by remember(session.username){mutableStateOf(false)}
    var message by remember(session.username){mutableStateOf("")}
    var suggestions by remember(session.username){mutableStateOf(emptyList<MobileAssistantSuggestion>())}
    BackHandler(onBack=onClose)
    MWPage("AI Assist","Choose live chat or a rules-based tool finder. Internet required.") {
        OutlinedButton(onClick=onClose){Text("Back to Quick Tools")}
        MWHubCard("Ask ChatGPT", "Live chat with your own eligible ChatGPT account. Separate authorization required.") {
            onOpenChat()
        }
        Text("Electrical Assistant (rules-based preview)",color=MobileText,fontSize=17.sp,fontWeight=FontWeight.SemiBold)
        Text("Describe the job to find an existing calculator. No live model calls. Do not enter personal or project-confidential information.",color=MobileMuted,fontSize=13.sp)
        OutlinedTextField(value=task,onValueChange={task=it.take(600);suggestions=emptyList();message=""},
            enabled=!busy,label={Text("What do you need to do?")},placeholder={Text("I need a 2-inch box offset")},
            modifier=Modifier.fillMaxWidth(),maxLines=4)
        Button(onClick={
            val requested=task.trim()
            if(requested.isNotEmpty()){
                busy=true;message="Finding matching tools…";suggestions=emptyList()
                scope.launch{
                    val result=withContext(Dispatchers.IO){runCatching{MobilePortalApi.assistantPreview(session.username,session.password,requested)}}
                    result.onSuccess{message=it.message;suggestions=it.suggestions}
                        .onFailure{message="Assistant unavailable. Check internet and sign-in, or use Quick Tools."}
                    busy=false
                }
            }
        },enabled=!busy&&task.isNotBlank(),modifier=Modifier.fillMaxWidth()){Text(if(busy)"Finding tools…" else "Find tools")}
        if(message.isNotBlank())Text(message,color=MobileText,fontSize=13.sp)
        for(suggestion in suggestions){
            MWHubCard(suggestion.target.title,suggestion.reason+" · Enter and review measurements in the calculator."){
                // Every allowlisted suggestion opens the shared worksheet with AI Assist.
                // The native calculators remain independently available in Quick Tools.
                onOpenWeb(suggestion.target.destination)
            }
        }
        Text("Suggestions are not calculations or code approval. Android preview launches tools without overwriting or importing values.",color=MobileMuted,fontSize=12.sp)
    }
}

private object MobilePortalApi {
    fun assistantPreview(username:String,password:String,task:String):MobileAssistantResponse {
        require(task.isNotBlank()&&task.length<=600)
        val url=URL(MOBILE_PORTAL_URL+"/api/chatgpt/assistant-preview")
        require(url.protocol=="https")
        val c=url.openConnection() as HttpURLConnection
        c.requestMethod="POST";c.instanceFollowRedirects=false;c.doOutput=true
        c.connectTimeout=15_000;c.readTimeout=20_000
        c.setRequestProperty("Authorization",basic(username,password))
        c.setRequestProperty("Content-Type","application/json")
        c.setRequestProperty("Accept","application/json")
        val body=JSONObject().put("task",task).toString().toByteArray(StandardCharsets.UTF_8)
        c.setFixedLengthStreamingMode(body.size)
        try{
            c.outputStream.use{it.write(body)}
            require(c.responseCode==200&&c.contentType?.substringBefore(';')=="application/json")
            val jsonText=c.inputStream.bufferedReader(StandardCharsets.UTF_8).use{reader->
                val chars=CharArray(2048);val result=StringBuilder()
                while(true){
                    val count=reader.read(chars)
                    if(count<0)break
                    require(result.length+count<=32768)
                    result.append(chars,0,count)
                }
                result.toString()
            }
            val json=JSONObject(jsonText);require(json.optString("mode")=="rules-preview")
            val list=json.optJSONArray("suggestions")
            val suggestions=mutableListOf<MobileAssistantSuggestion>()
            if(list!=null)for(i in 0 until minOf(4,list.length())){
                val item=list.optJSONObject(i)?:continue
                val target=mobileAssistantTarget(item.optString("toolId"),item.optString("path"))?:continue
                suggestions.add(MobileAssistantSuggestion(target,item.optString("reason").take(500)))
            }
            return MobileAssistantResponse(json.optString("message").take(500),suggestions)
        }finally{c.disconnect()}
    }

    fun health(): Boolean {
        val connection = URL("$MOBILE_PORTAL_URL/api/public/client-health").openConnection() as HttpURLConnection
        connection.requestMethod = "GET"
        connection.connectTimeout = 30_000
        connection.readTimeout = 90_000
        return try { connection.responseCode == 200 } finally { connection.disconnect() }
    }

    fun authorizedGet(path: String, username: String, password: String, accept: String = "application/json"): String {
        val connection = URL(MOBILE_PORTAL_URL + path).openConnection() as HttpURLConnection
        connection.requestMethod = "GET"
        connection.connectTimeout = 30_000
        connection.readTimeout = 120_000
        connection.instanceFollowRedirects = false
        connection.setRequestProperty("Authorization", basic(username, password))
        connection.setRequestProperty("Accept", accept)
        return read(connection)
    }

    fun revitSamplePdf(username:String,password:String):ByteArray {
        val connection=URL(MOBILE_PORTAL_URL+CONDUIT_SAMPLE_PDF_PATH).openConnection() as HttpURLConnection
        connection.requestMethod="GET"
        connection.instanceFollowRedirects=false
        connection.connectTimeout=30_000
        connection.readTimeout=60_000
        connection.setRequestProperty("Authorization",basic(username,password))
        connection.setRequestProperty("Accept","application/pdf")
        try {
            require(connection.responseCode==200 && connection.contentType?.substringBefore(';')=="application/pdf")
            val bytes=connection.inputStream.use { input ->
                val output=java.io.ByteArrayOutputStream(42284)
                val buffer=ByteArray(4096)
                while(output.size()<=42284){
                    val count=input.read(buffer,0,minOf(buffer.size,42285-output.size()))
                    if(count<0)break
                    if(count==0)throw java.io.IOException("Empty PDF read")
                    output.write(buffer,0,count)
                }
                output.toByteArray()
            }
            require(bytes.size==42284)
            val digest=java.security.MessageDigest.getInstance("SHA-256").digest(bytes).joinToString(""){"%02x".format(it)}
            require(digest=="897f5fecd9ba47e33b7a06809551f7e347d2bef5419acec9213aed30f4d9b596")
            return bytes
        } finally {connection.disconnect()}
    }

    fun requestAccountDeletion(username: String, password: String): String {
        val connection = URL("$MOBILE_PORTAL_URL/api/profile/account-deletion-request").openConnection() as HttpURLConnection
        connection.requestMethod = "POST"
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 30_000
        connection.readTimeout = 90_000
        connection.setRequestProperty("Authorization", basic(username, password))
        connection.setRequestProperty("X-Workbench-Deletion", "1")
        connection.setRequestProperty("Accept", "application/json")
        val response = JSONObject(read(connection))
        require(response.optBoolean("requested")) { "Request was not recorded" }
        return playDeletionStatusMessage(true, response.optString("stage"))
    }

    fun accountDeletionStatus(username: String, password: String): String {
        val response = JSONObject(authorizedGet("/api/profile/account-deletion-request", username, password))
        require(response.has("requested")) { "Unrecognized account deletion response" }
        return playDeletionStatusMessage(response.optBoolean("requested"), response.optString("stage"))
    }

    fun webSession(username: String, password: String): String {
        val body = "username=${encode(username)}&password=${encode(password)}"
        val connection = URL("$MOBILE_PORTAL_URL/login").openConnection() as HttpURLConnection
        connection.requestMethod = "POST"
        connection.instanceFollowRedirects = false
        connection.doOutput = true
        connection.connectTimeout = 30_000
        connection.readTimeout = 120_000
        connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
        connection.outputStream.use { it.write(body.toByteArray(StandardCharsets.UTF_8)) }
        try {
            val code = connection.responseCode
            if (code !in 200..399) throw IllegalStateException("Portal login returned HTTP $code")
            val cookies = connection.headerFields
                .filterKeys { it?.equals("Set-Cookie", ignoreCase = true) == true }
                .values.flatten().map { it.substringBefore(';') }.filter { it.contains('=') }
            if (cookies.isEmpty()) throw IllegalStateException("Portal did not return a secure session")
            return cookies.joinToString("; ")
        } finally { connection.disconnect() }
    }

    private fun read(connection: HttpURLConnection): String {
        try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code == 401 || code == 403) throw MobileAuthenticationRejected()
            if (code !in 200..299) throw IllegalStateException("Portal returned HTTP $code${if (body.isBlank()) "" else ": $body"}")
            return body
        } finally { connection.disconnect() }
    }

    private fun basic(username: String, password: String): String {
        val raw = "$username:$password".toByteArray(StandardCharsets.UTF_8)
        return "Basic ${Base64.getEncoder().encodeToString(raw)}"
    }

    private fun encode(value: String): String = URLEncoder.encode(value, StandardCharsets.UTF_8.toString())
}

private fun mobileMainThread(block: () -> Unit) {
    Handler(Looper.getMainLooper()).post(block)
}
