package com.gfh.electricalworkbench

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Device-local remembered login. Existing HTTPS APIs still require Basic authentication.
 * The reusable secret and profile are encrypted with a non-exportable Android Keystore key.
 * The ciphertext is excluded from Android backups; no plaintext password preference exists.
 */
internal object RememberedMobileSession {
    private const val ALIAS = "ewb.remembered.session.v1"
    private const val FILE = "ewb-session-v1.enc"
    private const val VERSION: Byte = 1
    private const val IV_BYTES = 12
    private val aad = "electrical-workbench/mobile-session/v1".toByteArray(Charsets.UTF_8)

    private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, FILE))
    private fun keys() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    private fun key(create: Boolean): SecretKey {
        val existing = keys().getKey(ALIAS, null) as? SecretKey
        if (existing != null) return existing
        check(create) { "Remembered sign-in key missing" }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build())
            generateKey()
        }
    }

    @Synchronized fun exists(context: Context): Boolean = file(context).baseFile.exists()

    /** Called only following a successful, authenticated bootstrap response. */
    @Synchronized fun save(context: Context, session: MobileSession): Boolean = runCatching {
        val payload = JSONObject()
            .put("username", session.username).put("password", session.password)
            .put("displayName", session.displayName).put("email", session.email)
            .put("tier", session.tier).put("loginProvider", session.loginProvider)
            .put("featureCount", session.featureCount)
            .put("chatGptAllowed", session.chatGptAllowed)
            .toString().toByteArray(Charsets.UTF_8)
        val encrypted = try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, key(true))
            cipher.updateAAD(aad)
            check(cipher.iv.size == IV_BYTES)
            byteArrayOf(VERSION) + cipher.iv + cipher.doFinal(payload)
        } finally { payload.fill(0) }
        val target = file(context)
        val output = target.startWrite()
        try {
            output.write(encrypted)
            target.finishWrite(output)
        } catch (error: Exception) {
            target.failWrite(output)
            throw error
        }
        true
    }.getOrDefault(false)

    @Synchronized fun restore(context: Context): MobileSession? {
        if (!exists(context)) return null
        return runCatching {
            val bytes = file(context).readFully()
            check(bytes.size in (1 + IV_BYTES + 16)..65536 && bytes[0] == VERSION)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(false), GCMParameterSpec(128, bytes.copyOfRange(1, 1 + IV_BYTES)))
            cipher.updateAAD(aad)
            val plain = cipher.doFinal(bytes, 1 + IV_BYTES, bytes.size - 1 - IV_BYTES)
            try {
                val row = JSONObject(String(plain, Charsets.UTF_8))
                val user = row.getString("username")
                val secret = row.getString("password")
                check(user.isNotBlank() && secret.isNotEmpty())
                MobileSession(user, secret, row.getString("displayName"), row.getString("email"),
                    row.getString("tier"), row.getString("loginProvider"), row.getInt("featureCount"), row.optBoolean("chatGptAllowed", true))
            } finally { plain.fill(0) }
        }.getOrNull()
    }

    /** Delete ciphertext AND encryption key on explicit sign-out or server rejection. */
    @Synchronized fun clear(context: Context) {
        file(context).delete()
        runCatching { keys().deleteEntry(ALIAS) }
    }
}

internal fun hasUsableInternet(context: Context): Boolean {
    val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
    val network = manager.activeNetwork ?: return false
    val capabilities = manager.getNetworkCapabilities(network) ?: return false
    return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
        capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
}

/** Distinguish explicit server rejection from outages, timeouts and TLS/network failures. */
internal class MobileAuthenticationRejected : Exception("Account sign-in was rejected. Connect and sign in again.")
