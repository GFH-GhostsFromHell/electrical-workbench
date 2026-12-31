package com.gfh.electricalworkbench

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.IBinder
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

/**
 * Continue with Google. The website does the Google part in the phone's own browser, because Google refuses sign-in
 * inside an app's web view. It returns a code that works once and only with the secret made here (PKCE).
 * The app exchanges it for a key of its own, which it keeps and sends exactly where a password goes.
 */
internal object GoogleAppSignIn {
    const val KEY_PREFIX = "ewbapp_"
    private const val PREFS = "ewb_google_sign_in"
    private const val WAIT_MS = 15L * 60L * 1000L

    /** What the browser returned, until the sign-in screen takes it. */
    var answer by mutableStateOf<Answer?>(null)

    data class Answer(val code: String, val verifier: String)
    class NotFinished(message: String) : Exception(message)

    /** Returns false when the phone has no browser. */
    fun start(context: Context): Boolean {
        val verifier = secret()
        val state = secret()
        // Saved, because Android may close the app while the browser is open.
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("verifier", verifier).putString("state", state).putLong("startedAt", System.currentTimeMillis()).commit()
        val page = Uri.parse(BuildConfig.PORTAL_ORIGIN).buildUpon().path("/app-sign-in")
            .appendQueryParameter("challenge", challenge(verifier)).appendQueryParameter("state", state).build()
        // The empty session asks the browser for a small window over the app; a browser without one opens normally.
        val open = Intent(Intent.ACTION_VIEW, page)
            .putExtras(Bundle().apply { putBinder("android.support.customtabs.extra.SESSION", null as IBinder?) })
        return try { context.startActivity(open); true } catch (_: ActivityNotFoundException) { false }
    }

    /** Accepts only the answer to the sign-in this phone started, once. */
    fun receive(context: Context, returned: Uri?): Boolean {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val verifier = prefs.getString("verifier", null)
        val state = prefs.getString("state", null)
        val age = System.currentTimeMillis() - prefs.getLong("startedAt", 0L)
        if (returned == null || !returned.isHierarchical || verifier == null || state == null) return false
        val code = returned.getQueryParameter("code")
        if (code.isNullOrBlank() || returned.getQueryParameter("state") != state) return false
        prefs.edit().clear().commit()
        if (age !in 0..WAIT_MS) return false
        answer = Answer(code, verifier)
        return true
    }

    /** The account name and this phone's key. */
    fun exchange(answer: Answer): Pair<String, String> {
        val (status, body) = post("/api/public/app-sign-in/exchange",
            JSONObject().put("code", answer.code).put("verifier", answer.verifier))
        if (status == 400) throw NotFinished("Google sign-in took too long or was already used. Try again.")
        if (status != 200) throw NotFinished("Google sign-in could not be finished right now. Try again.")
        val signedIn = JSONObject(body)
        val key = signedIn.getString("key")
        check(key.startsWith(KEY_PREFIX)) { "Unexpected sign-in answer" }
        return signedIn.getString("username") to key
    }

    /** Signing out ends this phone's key on the server too. Without a connection it ends by itself after 180 days unused. */
    fun end(secret: String) {
        if (!secret.startsWith(KEY_PREFIX)) return
        Thread { runCatching { post("/api/public/app-sign-in/end", JSONObject().put("key", secret)) } }.start()
    }

    internal fun challenge(verifier: String): String =
        encode(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII)))

    private fun secret() = encode(ByteArray(32).also { SecureRandom().nextBytes(it) })
    private fun encode(bytes: ByteArray) = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)

    private fun post(path: String, json: JSONObject): Pair<Int, String> {
        val connection = URL(BuildConfig.PORTAL_ORIGIN + path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.instanceFollowRedirects = false
            connection.doOutput = true
            connection.connectTimeout = 30_000
            connection.readTimeout = 60_000
            connection.setRequestProperty("Content-Type", "application/json")
            connection.setRequestProperty("Accept", "application/json")
            connection.outputStream.use { it.write(json.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            return status to if (status == 200) connection.inputStream.bufferedReader().use { it.readText() } else ""
        } finally { connection.disconnect() }
    }
}

/** Opened by the browser. It shows nothing: it hands the answer over and returns to the app, closing the browser window. */
class GoogleSignInReturnActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        GoogleAppSignIn.receive(this, intent?.data)
        startActivity(Intent(this, MobileWorkbenchActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        finish()
    }
}
