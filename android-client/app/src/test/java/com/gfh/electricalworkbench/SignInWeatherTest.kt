package com.gfh.electricalworkbench

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class SignInWeatherTest {
    @Test fun readsThePortalAnswer() {
        val snow = signInWeather("""{"place":"Toronto","sky":"snow","words":"Light Snow","celsius":-5,"night":true}""")
        assertEquals(SignInWeather("snow", "Toronto: Light Snow, −5 °C · Environment Canada", true), snow)
        assertEquals("Toronto: Fog · Environment Canada", signInWeather("""{"sky":"fog","words":null,"celsius":null}""")?.line)
    }

    @Test fun anUnknownAnswerKeepsThePlainPicture() {
        for (answer in listOf("", "<html>", "{}", """{"sky":null,"words":"Snow"}""", """{"sky":"lava"}""")) assertNull(answer, signInWeather(answer))
    }
}
