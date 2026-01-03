import { ChannelType, PermissionFlagsBits } from "discord.js"
import { queueModel } from "../database/models/queue.js"

export default {
  name: "queueStatusUpdated",
  async execute(data) {
    const { guildId, client, queueId, newStatus, ticketChannelId } = data

    try {
      console.log(`[v0] Processing queueStatusUpdated event: queue=${queueId}, status=${newStatus}, channel=${ticketChannelId}`)
      
      // Get the guild from the client
      const guild = client.guilds.cache.get(guildId)
      if (!guild) {
        console.error(`[v0] Guild ${guildId} not found`)
        return
      }

      const ticketChannel = guild.channels.cache.get(ticketChannelId)

      if (!ticketChannel) {
        console.error(`[v0] Ticket channel ${ticketChannelId} not found in guild ${guildId}`)
        return
      }

      // Get queue entry to find the buyer ID
      const queueEntry = queueModel.getById(queueId)
      if (!queueEntry) {
        console.warn(`[v0] Queue entry ${queueId} not found`)
        return
      }

      let categoryName
      let statusPrefix
      if (newStatus === "processing") {
        categoryName = "processing !"
        statusPrefix = "processing"
      } else if (newStatus === "done") {
        categoryName = "done !"
        statusPrefix = "done"
      } else {
        console.warn(`[v0] Unknown status: ${newStatus}`)
        return
      }

      console.log(`[v0] Status mapping: newStatus="${newStatus}" -> categoryName="${categoryName}", statusPrefix="${statusPrefix}"`)
      console.log(`[v0] Looking for category: "${categoryName}"`)
      let category = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildCategory && c.name.toLowerCase() === categoryName.toLowerCase(),
      )

      if (!category) {
        console.log(`[v0] Category not found, creating "${categoryName}"`)
        category = await guild.channels.create({
          name: categoryName,
          type: ChannelType.GuildCategory,
        })
        console.log(`[v0] Created category: ${category.id}`)
      } else {
        console.log(`[v0] Found existing category: ${category.id}`)
      }

      console.log(`[v0] Moving channel ${ticketChannel.id} to category ${category.id}`)
      try {
        await ticketChannel.setParent(category.id)
        console.log(`[v0] Successfully moved ticket channel to ${categoryName}`)
        
        // Update ticket channel permissions
        console.log(`[v0] Updating ticket channel permissions for buyer ${queueEntry.buyer_id}`)
        const permissionOverwrites = [
          {
            id: guild.id,
            deny: [PermissionFlagsBits.ViewChannel],
          },
          {
            id: queueEntry.buyer_id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          },
        ]

        // Add staff/admin/owner role permissions
        const staffRole = guild.roles.cache.find((r) => r.name.toLowerCase() === "staff")
        const adminRole = guild.roles.cache.find((r) => r.name.toLowerCase() === "admin")
        const ownerRole = guild.roles.cache.find((r) => r.name.toLowerCase() === "owner")

        if (staffRole) {
          permissionOverwrites.push({
            id: staffRole.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          })
        }
        if (adminRole) {
          permissionOverwrites.push({
            id: adminRole.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          })
        }
        if (ownerRole) {
          permissionOverwrites.push({
            id: ownerRole.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          })
        }

        await ticketChannel.permissionOverwrites.set(permissionOverwrites)
        console.log(`[v0] Updated ticket channel permissions`)
        
        // Wait a moment for Discord to process the move, then refresh the channel object
        await new Promise(resolve => setTimeout(resolve, 500))
        const refreshedChannel = await guild.channels.fetch(ticketChannelId)
        
        // Update the ticket channel name to reflect the new status
        const currentName = refreshedChannel.name
        const nameParts = currentName.split(" . ")
        
        let newChannelName
        if (nameParts.length >= 4) {
          // Format: status . username . amount . queueId
          newChannelName = `${statusPrefix} . ${nameParts.slice(1).join(" . ")}`
        } else if (nameParts.length >= 2) {
          // Format: status . rest
          newChannelName = `${statusPrefix} . ${nameParts.slice(1).join(" . ")}`
        } else {
          // Fallback: just prepend status to the name or replace first part
          newChannelName = `${statusPrefix}-${currentName.replace(/^[^-]*-?/, '')}`
        }
        
        console.log(`[v0] Updating channel name from "${currentName}" to "${newChannelName}"`)
        await refreshedChannel.setName(newChannelName)
        console.log(`[v0] Successfully updated ticket channel name to: ${newChannelName}`)
      } catch (moveErr) {
        console.error(`[v0] Failed to move/rename channel:`, moveErr.message)
      }
    } catch (error) {
      console.error("[v0] Error handling queue status update:", error)
    }
  },
}
