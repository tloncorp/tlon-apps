package io.tlon.landscape.notifications

import expo.modules.notifications.notifications.NotificationManager
import expo.modules.notifications.notifications.interfaces.NotificationListener
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Covers `patches/expo-notifications@58.1.4.patch`. */
class NotificationManagerTest {
    // Expo destroys the listener's module right after removing it, and a listener that is still
    // being called then throws (TLON-7706).
    @Test
    fun `removing a listener waits for a delivery in progress`() {
        val delivering = CountDownLatch(1)
        val finishDelivery = CountDownLatch(1)
        val removed = CountDownLatch(1)
        val listener = object : NotificationListener {
            override fun onNotificationsDropped() {
                delivering.countDown()
                finishDelivery.await(5, TimeUnit.SECONDS)
            }
        }
        NotificationManager.addListener(listener)

        thread { NotificationManager.onNotificationsDropped() }
        assertTrue(delivering.await(5, TimeUnit.SECONDS))
        thread {
            NotificationManager.removeListener(listener)
            removed.countDown()
        }

        assertFalse(removed.await(200, TimeUnit.MILLISECONDS))
        finishDelivery.countDown()
        assertTrue(removed.await(5, TimeUnit.SECONDS))
    }
}
