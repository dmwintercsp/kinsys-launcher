package com.kintolauncher.ui.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintolauncher.aura.AuraAiConfig
import com.kintolauncher.aura.AuraIndexSnapshot
import com.kintolauncher.model.ArcCatalogs
import com.kintolauncher.model.ArcLayoutMode
import com.kintolauncher.model.Handedness
import com.kintolauncher.model.LauncherSettings
import com.kintolauncher.model.SkinCategory
import com.kintolauncher.model.ThemeCategory

@Composable
fun KintoSettingsSheet(
    settings: LauncherSettings,
    auraSnapshot: AuraIndexSnapshot,
    onUpdateSettings: (LauncherSettings) -> Unit,
    onUpdateAuraAiConfig: (AuraAiConfig) -> Unit,
    onGrantNotificationAccess: () -> Unit,
    onRequestCalendarAccess: () -> Unit,
    onClose: () -> Unit
) {
    var skinFilter by remember { mutableStateOf(SkinCategory.GAMES) }
    var themeFilter by remember { mutableStateOf(ThemeCategory.GAMES) }
    var cloudUrlDraft by remember(auraSnapshot.aiConfig.cloudBaseUrl) {
        mutableStateOf(auraSnapshot.aiConfig.cloudBaseUrl)
    }
    val activePalette = ArcCatalogs.paletteById(settings.themeId)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xF50B0E14))
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp, vertical = 14.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text("Customize Kinto", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                Text(
                    "Mix any Layout, Arc Skin, and Color Palette freely",
                    color = Color(0xFF94A3B8),
                    fontSize = 12.sp
                )
            }
            IconButton(onClick = onClose) {
                Icon(Icons.Rounded.Close, contentDescription = "Close Settings", tint = Color.White)
            }
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(top = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp)
        ) {
            // 1. Arc Architecture (Kinetic Orbit vs Curved Spine)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("ARC ARCHITECTURE", color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    ArcLayoutMode.entries.forEach { mode ->
                        val selected = settings.layoutMode == mode
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) activePalette.primary.copy(alpha = 0.16f) else Color(0xFF141923))
                                .border(
                                    1.2.dp,
                                    if (selected) activePalette.primary else Color.White.copy(alpha = 0.1f),
                                    RoundedCornerShape(14.dp)
                                )
                                .clickable { onUpdateSettings(settings.copy(layoutMode = mode)) }
                                .padding(12.dp)
                        ) {
                            Text(mode.label, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text(mode.subtitle, color = Color(0xFF94A3B8), fontSize = 11.sp, lineHeight = 14.sp)
                        }
                    }
                }
            }

            // 2. Arc Skins (15 Core + Universe Skins)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("ARC SKIN (15)", color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SkinCategory.entries.forEach { cat ->
                            val active = skinFilter == cat
                            Text(
                                text = cat.label,
                                color = if (active) Color(0xFF0B0E14) else Color(0xFFCBD5E1),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (active) activePalette.primary else Color(0xFF1A2230))
                                    .clickable { skinFilter = cat }
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                val visibleSkins = ArcCatalogs.skins.filter { it.category == skinFilter }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    visibleSkins.forEach { skin ->
                        val selected = settings.skinId == skin.id
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) activePalette.primary.copy(alpha = 0.16f) else Color(0xFF141923))
                                .border(
                                    1.2.dp,
                                    if (selected) activePalette.primary else Color.White.copy(alpha = 0.08f),
                                    RoundedCornerShape(14.dp)
                                )
                                .clickable {
                                    onUpdateSettings(
                                        settings.copy(
                                            skinId = skin.id,
                                            themeId = skin.defaultThemeId ?: settings.themeId
                                        )
                                    )
                                }
                                .padding(horizontal = 14.dp, vertical = 11.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text(skin.name, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                    Text(skin.inspiration, color = activePalette.primary, fontSize = 11.sp)
                                }
                                Text(skin.tagline, color = Color(0xFF94A3B8), fontSize = 11.5.sp)
                            }
                        }
                    }
                }
            }

            // 3. Decoupled Color Palettes (17 Themes)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("COLOR PALETTE (17)", color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        ThemeCategory.entries.forEach { cat ->
                            val active = themeFilter == cat
                            Text(
                                text = cat.label,
                                color = if (active) Color(0xFF0B0E14) else Color(0xFFCBD5E1),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (active) activePalette.primary else Color(0xFF1A2230))
                                    .clickable { themeFilter = cat }
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(ArcCatalogs.palettes.filter { it.category == themeFilter }, key = { it.id }) { pal ->
                        val selected = settings.themeId == pal.id
                        Column(
                            modifier = Modifier
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) pal.primary.copy(alpha = 0.18f) else Color(0xFF141923))
                                .border(
                                    1.2.dp,
                                    if (selected) pal.primary else Color.White.copy(alpha = 0.08f),
                                    RoundedCornerShape(14.dp)
                                )
                                .clickable { onUpdateSettings(settings.copy(themeId = pal.id)) }
                                .padding(horizontal = 12.dp, vertical = 10.dp)
                        ) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(12.dp).clip(CircleShape).background(pal.primary))
                                Box(Modifier.size(12.dp).clip(CircleShape).background(pal.secondary))
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(pal.label, color = Color.White, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                            Text(pal.inspiration, color = Color(0xFF94A3B8), fontSize = 10.5.sp)
                        }
                    }
                }
            }

            // 4. Edge Handles & Hardware Controls
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("EDGE TRIGGERS & CONTROLS", color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Handedness.entries.forEach { hand ->
                        val selected = settings.handedness == hand
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (selected) activePalette.primary else Color(0xFF141923))
                                .clickable { onUpdateSettings(settings.copy(handedness = hand)) }
                                .padding(vertical = 9.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = hand.label,
                                color = if (selected) Color(0xFF0B0E14) else Color.White,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Outer Quick-Action Ring", color = Color.White, fontSize = 14.sp)
                    Switch(
                        checked = settings.outerRingEnabled,
                        onCheckedChange = { onUpdateSettings(settings.copy(outerRingEnabled = it)) }
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Brightness & Volume Sliders", color = Color.White, fontSize = 14.sp)
                    Switch(
                        checked = settings.curvedSlidersEnabled,
                        onCheckedChange = { onUpdateSettings(settings.copy(curvedSlidersEnabled = it)) }
                    )
                }
            }

            // 5. AURA Hybrid AI (On-Device Gemini Nano First -> Cloud Fallback)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0xFF141923))
                    .border(1.dp, activePalette.primary.copy(alpha = 0.25f), RoundedCornerShape(14.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "AURA AI (ON-DEVICE NANO → CLOUD FALLBACK)",
                    color = activePalette.primary,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.9.sp
                )
                Text(
                    text = if (auraSnapshot.aiCoreAvailable) {
                        "Google AICore / Gemini Nano detected · Runs on-device first"
                    } else {
                        "On-Device AI active first · Cloud fallback for ambiguous signals"
                    },
                    color = Color(0xFFCBD5E1),
                    fontSize = 12.sp
                )
                Text(
                    text = auraSnapshot.lastStatusLine,
                    color = Color(0xFF94A3B8),
                    fontSize = 11.sp
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (auraSnapshot.notificationAccessGranted) Color(0x3322C55E) else activePalette.primary)
                            .clickable(onClick = onGrantNotificationAccess)
                            .padding(vertical = 9.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (auraSnapshot.notificationAccessGranted) "Notifications: ON" else "Enable Notifications",
                            color = if (auraSnapshot.notificationAccessGranted) Color(0xFF86EFAC) else Color(0xFF0B0E14),
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (auraSnapshot.calendarAccessGranted) Color(0x3322C55E) else Color(0xFF1E293B))
                            .clickable(onClick = onRequestCalendarAccess)
                            .padding(vertical = 9.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (auraSnapshot.calendarAccessGranted) "Calendar: ON" else "Enable Calendar",
                            color = if (auraSnapshot.calendarAccessGranted) Color(0xFF86EFAC) else Color.White,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Cloud Gemini Fallback (Tier 2)", color = Color.White, fontSize = 13.sp)
                    Switch(
                        checked = auraSnapshot.aiConfig.cloudFallbackEnabled,
                        onCheckedChange = {
                            onUpdateAuraAiConfig(auraSnapshot.aiConfig.copy(cloudFallbackEnabled = it))
                        }
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Pro Deep Shield (Cold Outreach)", color = Color.White, fontSize = 13.sp)
                    Switch(
                        checked = auraSnapshot.aiConfig.proDeepShieldEnabled,
                        onCheckedChange = {
                            onUpdateAuraAiConfig(auraSnapshot.aiConfig.copy(proDeepShieldEnabled = it))
                        }
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Auto-Dismiss Shielded Spam", color = Color.White, fontSize = 13.sp)
                    Switch(
                        checked = auraSnapshot.aiConfig.autoCancelShieldedNotifs,
                        onCheckedChange = {
                            onUpdateAuraAiConfig(auraSnapshot.aiConfig.copy(autoCancelShieldedNotifs = it))
                        }
                    )
                }

                OutlinedTextField(
                    value = cloudUrlDraft,
                    onValueChange = { cloudUrlDraft = it },
                    label = { Text("Cloud Backend URL (optional Tier 2)", fontSize = 11.sp) },
                    placeholder = { Text("https://your-kinto-server.run.app", fontSize = 12.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(activePalette.primary)
                        .clickable {
                            onUpdateAuraAiConfig(auraSnapshot.aiConfig.copy(cloudBaseUrl = cloudUrlDraft.trim()))
                        }
                        .padding(vertical = 9.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Save Cloud Fallback URL",
                        color = Color(0xFF0B0E14),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}
