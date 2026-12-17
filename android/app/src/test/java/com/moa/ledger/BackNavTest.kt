package com.moa.ledger

import org.junit.Assert.assertEquals
import org.junit.Test

class BackNavTest {
    @Test fun webClosedASheet() = assertEquals(BackNav.Action.HANDLED_BY_WEB, BackNav.decide("true", true))
    @Test fun goesBackInHistory() = assertEquals(BackNav.Action.GO_BACK, BackNav.decide("false", true))
    @Test fun leavesAppAtTheFirstPage() = assertEquals(BackNav.Action.LEAVE_APP, BackNav.decide("false", false))
    @Test fun oldWebOrNullResultFallsBackToHistory() = assertEquals(BackNav.Action.GO_BACK, BackNav.decide(null, true))
}
