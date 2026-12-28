// Written by scripts/calculation-register.cjs. Do not edit by hand.
package com.gfh.electricalworkbench

/** What was checked for each native calculator, the same words the web pages show. */
internal object CheckStatus {
    private val notes = mapOf(
        "voltage-drop" to "Checked against published guidance (8-102, 8-104), not a licensed Code book. No reactance, so large wire in steel conduit drops more than shown.",
        "ampacity-correction" to "Unverified. The arithmetic is tested, but the rule or table (4-004, 4-006; Tables 1 to 5C) was not confirmed. No row of Tables 1 to 4, 5A or 5C was compared with a licensed copy. Check your Code book.",
        "transformer-current" to "Checked arithmetic. No Code rule is applied.",
        "transformer-fault" to "Checked arithmetic. No Code rule is applied. Not an interrupting-rating study.",
        "transformer-size" to "Unverified. The arithmetic is tested, but the rule or table (8-104) was not confirmed. Demand percentages are not checked against Section 8. Check your Code book.",
        "motor-branch" to "Unverified. The arithmetic is tested, but the rule or table (28-106, 28-200, Table 29, 28-306) was not confirmed. The 125% wire, normal device and 125% or 115% overload figures come from the course keys. Tables 44 and 45 are not stored, so the current is typed in. Check your Code book.",
        "busbar" to "Unverified. The arithmetic is tested, but the rule or table (4-036) was not confirmed. Densities, the 1200 A limit and the thickness all need a licensed copy. Check your Code book.",
        "capacitor" to "Unverified. The arithmetic is tested, but the rule or table (26-208, 26-210, 26-214) was not confirmed. Capacitors on the load side of a motor starter are not covered. Check your Code book.",
        "power-factor" to "Checked arithmetic. No Code rule is applied.",
        "welder" to "Unverified. The arithmetic is tested, but the rule or table (42-006, 42-008, 42-014, 42-016) was not confirmed. Tables 42A to 42C need a licensed copy. The device list starts at 15 A, so under 7.5 A input for arc, or 5 A for resistance, none is shown. Check your Code book.",
        "compressor" to "Unverified. The arithmetic is tested, but the rule or table (28-704 to 28-710) was not confirmed. Rule text needs a licensed copy. Check your Code book.",
        "pull-box" to "Unverified. The arithmetic is tested, but the rule or table (12-3036) was not confirmed. Rule text needs a licensed copy. Check your Code book."
    )
    fun note(id: String): String = notes[id] ?: "Unverified. Check your Code book."
}
