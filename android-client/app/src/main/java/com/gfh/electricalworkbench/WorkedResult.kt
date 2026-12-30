package com.gfh.electricalworkbench

/** Shown in place of an answer once an entry has changed since it was worked out. */
internal const val ENTRIES_CHANGED = "Entries changed. Calculate again."

/**
 * An answer and the entries it came from. An old answer must never sit beside new entries, where it reads as theirs.
 * A message that is not an answer, such as "Loaded your bender", has no entries and always shows.
 */
internal data class WorkedResult(val text: String, val from: List<Any?>? = null) {
    fun current(now: List<Any?>): Boolean = from == null || from == now
    fun shown(now: List<Any?>): String = if (current(now)) text else ENTRIES_CHANGED
}
