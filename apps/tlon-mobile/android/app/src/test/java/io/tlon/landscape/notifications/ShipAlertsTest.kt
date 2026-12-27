package io.tlon.landscape.notifications

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Test

class ShipAlertsTest {
    @Test
    fun emptyOrMutedActivityDoesNotAlert() {
        assertEquals(ActivitySummary(0, 0), notificationSummary(JSONArray()))
        assertEquals(ActivitySummary(0, 0), notificationSummary(JSONArray("""
            [{"source":{"base":null},"activity":{"notify":false,"notify-count":1,"recency":42}}]
        """)))
    }

    @Test
    fun aggregateIsCountedOnceRegardlessOfOrder() {
        val pairs = JSONArray("""
            [
              {"source":{"ship":"~zod"},"activity":{"notify":true,"notify-count":2,"recency":42}},
              {"source":{"base":null},"activity":{"notify":true,"notify-count":3,"recency":1000000000000}}
            ]
        """)
        assertEquals(ActivitySummary(1000000000000L, 3), notificationSummary(pairs))
    }
}
