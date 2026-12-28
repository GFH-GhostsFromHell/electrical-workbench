package com.gfh.electricalworkbench

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class AssistBridgeTest {
    @Test fun onlyKnownRequestsAreTaken() {
        for (name in listOf("status", "enable", "disable", "download")) {
            assertTrue(isAssistRequest(1, name, ""))
            assertFalse(isAssistRequest(1, name, "text"))
        }
        for (name in listOf("device", "external")) {
            assertTrue(isAssistRequest(1, name, "Load: 40 A"))
            assertFalse(isAssistRequest(1, name, " "))
            assertFalse(isAssistRequest(1, name, "x".repeat(MAX_ASSIST_TEXT + 1)))
        }
        assertFalse(isAssistRequest(0, "status", ""))
        assertFalse(isAssistRequest(1, "token", ""))
    }

    @Test fun anAnswerCannotBecomeScript() {
        val body = JSONObject().put("text", "\"),alert(1),(\"\n</script>\\")
        val script = assistReplyScript(7, true, body)
        val start = "window.EWBAssistReply&&window.EWBAssistReply(7,true,"
        assertTrue(script.startsWith(start) && script.endsWith(")"))
        val quoted = org.json.JSONTokener(script.removePrefix(start).dropLast(1)).nextValue() as String
        assertEquals(body.getString("text"), JSONObject(quoted).getString("text"))
    }

    @Test fun chatGptIsBlockedOnlyWhenTheAccountSaysSo() {
        assertFalse(chatGptAllowed(JSONObject("""{"ASK_CHATGPT":false}""")))
        assertTrue(chatGptAllowed(JSONObject("""{"ASK_CHATGPT":true}""")))
        assertTrue(chatGptAllowed(null))
    }
}
