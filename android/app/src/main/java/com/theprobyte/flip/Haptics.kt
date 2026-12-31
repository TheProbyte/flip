package com.theprobyte.flip

import android.content.Context
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationEffect
import android.os.VibrationEffect.Composition
import android.os.Vibrator

/** One knock of the motor: what kind, how strong 0..1, and ms after the one before. */
data class Knock(val kind: String, val strength: Float, val after: Int)

/** What the game asks to be felt: `click:0.90:0,tick:0.40:45` for knocks, or `~60:255,40:80` for a buzz as ms and strength. */
object Feel {
    fun knocks(what: String): List<Knock> = what.split(',').mapNotNull {
        val (kind, strength, after) = it.split(':').takeIf { p -> p.size == 3 } ?: return@mapNotNull null
        Knock(kind, (strength.toFloatOrNull() ?: return@mapNotNull null).coerceIn(0f, 1f), (after.toIntOrNull() ?: 0).coerceIn(0, 1000))
    }

    fun wave(what: String): List<Pair<Long, Int>> = what.removePrefix("~").split(',').mapNotNull {
        val (ms, strength) = it.split(':').takeIf { p -> p.size == 2 } ?: return@mapNotNull null
        (ms.toLongOrNull() ?: return@mapNotNull null).coerceIn(1, 1000) to (strength.toIntOrNull() ?: 0).coerceIn(0, 255)
    }
}

class Haptics(context: Context) {
    @Suppress("DEPRECATION")
    private val motor = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator?

    // With a game's label it follows the phone's setting for games and media rather than the one for touches.
    private val game = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()

    /** The knocks this motor knows, by name. */
    private val known: Map<String, Int> = buildMap {
        if (Build.VERSION.SDK_INT < 30 || motor == null) return@buildMap
        put("click", Composition.PRIMITIVE_CLICK)
        put("tick", Composition.PRIMITIVE_TICK)
        put("rise", Composition.PRIMITIVE_QUICK_RISE)
        put("fall", Composition.PRIMITIVE_QUICK_FALL)
        if (Build.VERSION.SDK_INT >= 31) {
            put("thud", Composition.PRIMITIVE_THUD)
            put("low", Composition.PRIMITIVE_LOW_TICK)
        }
    }.filterValues { Build.VERSION.SDK_INT >= 30 && motor!!.areAllPrimitivesSupported(it) }

    /** False when this phone can't do it, so the game can fall back on a plain buzz. */
    fun play(what: String): Boolean {
        if (motor == null || !motor.hasVibrator()) return false
        val effect = if (what.startsWith("~")) wave(what) else knocks(what)
        if (effect == null) return false
        @Suppress("DEPRECATION")
        motor.vibrate(effect, game)
        return true
    }

    private fun wave(what: String): VibrationEffect? {
        val parts = Feel.wave(what)
        if (!motor!!.hasAmplitudeControl() || parts.none { it.second > 0 }) return null
        return VibrationEffect.createWaveform(parts.map { it.first }.toLongArray(), parts.map { it.second }.toIntArray(), -1)
    }

    private fun knocks(what: String): VibrationEffect? {
        val parts = Feel.knocks(what)
        if (Build.VERSION.SDK_INT < 30 || parts.isEmpty() || parts.any { it.kind !in known }) return null
        val all = VibrationEffect.startComposition()
        for (k in parts) all.addPrimitive(known.getValue(k.kind), k.strength, k.after)
        return all.compose()
    }
}
