package com.theprobyte.flip

import org.junit.Assert.assertEquals
import org.junit.Test

class FeelTest {
    @Test
    fun readsKnocks() = assertEquals(listOf(Knock("click", 0.9f, 0), Knock("tick", 0.4f, 45)), Feel.knocks("click:0.90:0,tick:0.40:45"))

    @Test
    fun readsAWave() = assertEquals(listOf(60L to 255, 40L to 80), Feel.wave("~60:255,40:80"))

    @Test
    fun keepsWithinWhatTheMotorTakes() {
        assertEquals(listOf(Knock("thud", 1f, 1000)), Feel.knocks("thud:7:99999"))
        assertEquals(listOf(1L to 255), Feel.wave("~0:900"))
    }

    @Test
    fun leavesOutWhatMakesNoSense() {
        assertEquals(emptyList<Knock>(), Feel.knocks("click"))
        assertEquals(emptyList<Pair<Long, Int>>(), Feel.wave("~a:b"))
    }
}
