package com.gfh.electricalworkbench

/** The route files of "Count symbols on a plan". The website gives them only to Tier 3 and up, and so do the packaged copies. */
internal val PLAN_ROUTE_FILES = setOf("plan-route.js", "plan-route-engine.js", "plan-route-3d.js", "plan-route-pdf.js", "plan-route-sample.js", "plan-route-walk.js")

/** The tier is the one from the last sign-in, so a returning person keeps routes offline. */
internal fun planRoutesOpen(tier: String): Boolean = tier == "TIER_3" || tier == "TIER_4" || tier == "ADMIN"
