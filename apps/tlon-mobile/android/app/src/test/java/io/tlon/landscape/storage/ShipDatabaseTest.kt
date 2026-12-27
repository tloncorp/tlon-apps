package io.tlon.landscape.storage

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.UUID

class ShipDatabaseTest {
    @get:Rule val files = TemporaryFolder()

    private fun databasePath(name: String) = File(files.root, "databases/$name")

    @Test
    fun logoutCleansOnlyTheRetiredDatabaseAndSidecars() {
        val location = files.newFolder("databases", "default")
        val id = UUID.randomUUID().toString()
        val legacy = File(location, "tlon.sqlite").apply { writeText("original") }
        val retired = listOf("", "-journal", "-wal", "-shm").map { suffix ->
            File(location, "tlon-$id.sqlite$suffix").apply { writeText("removed") }
        }
        assertTrue(ShipProfiles.removeDatabaseFiles(::databasePath, id))
        assertTrue(retired.none { it.exists() })
        assertTrue(legacy.exists())
        assertTrue(ShipProfiles.removeDatabaseFiles(::databasePath, id))
        assertFalse(ShipProfiles.removeDatabaseFiles(::databasePath, "../tlon"))
        assertTrue(ShipProfiles.removeDatabaseFiles(::databasePath, "legacy"))
        assertFalse(legacy.exists())
    }

    @Test
    fun unfinishedCleanupCanRetryEvenWhenOnlyTheJournalRemains() {
        val location = files.newFolder("databases", "default")
        val journal = File(location, "tlon.sqlite-journal")
        journal.mkdir()
        assertFalse(ShipProfiles.removeDatabaseFiles(::databasePath, "legacy"))
        assertTrue(journal.delete())
        journal.writeText("remaining")
        assertTrue(ShipProfiles.removeDatabaseFiles(::databasePath, "legacy"))
        assertFalse(journal.exists())
    }
}
