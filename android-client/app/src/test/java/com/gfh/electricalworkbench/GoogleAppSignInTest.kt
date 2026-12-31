package com.gfh.electricalworkbench

import android.app.Application
import android.content.Intent
import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class GoogleAppSignInTest {
    private val app: Application = RuntimeEnvironment.getApplication()
    @Before fun nothingWaiting() { GoogleAppSignIn.answer = null }

    private fun started(): Uri {
        assertTrue(GoogleAppSignIn.start(Robolectric.buildActivity(android.app.Activity::class.java).get()))
        return shadowOf(app).nextStartedActivity.data!!
    }
    private fun back(state: String?, code: String = "code-1") =
        Uri.parse("com.gfh.electricalworkbench://google-sign-in?code=$code&state=$state")

    @Test fun theSecretStaysOnThePhone() {
        val page = started()
        assertEquals("/app-sign-in", page.path)
        assertEquals(43, page.getQueryParameter("challenge")!!.length)
        assertTrue(GoogleAppSignIn.receive(app, back(page.getQueryParameter("state"))))
        val answer = GoogleAppSignIn.answer!!
        assertEquals("code-1", answer.code)
        assertEquals(page.getQueryParameter("challenge"), GoogleAppSignIn.challenge(answer.verifier))
        assertFalse(page.toString().contains(answer.verifier))
    }

    // RFC 7636, appendix B
    @Test fun theChallengeFollowsTheStandard() =
        assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", GoogleAppSignIn.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"))

    @Test fun anAnswerThisPhoneDidNotAskForIsIgnored() {
        assertFalse(GoogleAppSignIn.receive(app, back("anything")))
        val state = started().getQueryParameter("state")
        assertFalse(GoogleAppSignIn.receive(app, back("wrong")))
        assertFalse(GoogleAppSignIn.receive(app, back(state, code = "")))
        assertNull(GoogleAppSignIn.answer)
        assertTrue(GoogleAppSignIn.receive(app, back(state)))
        assertFalse("used once", GoogleAppSignIn.receive(app, back(state)))
    }

    @Test fun theBrowserCanOpenTheReturnScreenAndItGoesBackToTheApp() {
        val state = started().getQueryParameter("state")
        val link = Intent(Intent.ACTION_VIEW, back(state)).addCategory(Intent.CATEGORY_BROWSABLE).setPackage(app.packageName)
        assertNotNull(app.packageManager.resolveActivity(link, 0))
        val screen = Robolectric.buildActivity(GoogleSignInReturnActivity::class.java, link).create().get()
        assertTrue(screen.isFinishing)
        assertNotNull(GoogleAppSignIn.answer)
        assertEquals(MobileWorkbenchActivity::class.java.name, shadowOf(screen).nextStartedActivity.component!!.className)
    }
}
