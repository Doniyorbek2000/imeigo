package uz.nasiyaguard.agent.policy

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.nasiyaguard.agent.data.local.isLocked
import uz.nasiyaguard.agent.data.model.DeviceStatus

class AgentPolicyTest {
    @Test
    fun `an unpaid phone locks at the deadline without the server`() {
        assertFalse(isLocked(DeviceStatus.ACTIVE, null, 100))
        assertFalse(isLocked(DeviceStatus.ACTIVE, 101, 100))
        assertTrue(isLocked(DeviceStatus.ACTIVE, 100, 100))
        assertTrue(isLocked(DeviceStatus.LOCKED, null, 100))
        assertFalse(isLocked(DeviceStatus.PAID_OFF, 1, 100))
    }

    private val paidAt = 1_000_000L

    @Test
    fun `phone is released only after the grace period`() {
        assertFalse(AgentPolicy.isReleaseDue(null, paidAt))
        assertFalse(AgentPolicy.isReleaseDue(paidAt, paidAt + AgentPolicy.RELEASE_GRACE_MS - 1))
        assertTrue(AgentPolicy.isReleaseDue(paidAt, paidAt + AgentPolicy.RELEASE_GRACE_MS))
    }
}
