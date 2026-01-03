import { queueModel } from "../database/models/queue.js"
import { ticketModel } from "../database/models/ticket.js"
import { verificationModel } from "../database/models/verification.js"
import { orderModel } from "../database/models/order.js"
import { paymentModel } from "../database/models/payment.js"
import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags, // Add this import for MessageFlags
} from "discord.js"

export default {
  name: "interactionCreate",
  async execute(interaction) {
    // Handle slash commands
    if (interaction.isChatInputCommand()) {
      const command = interaction.client.commands.get(interaction.commandName)

      if (!command) {
        console.error(`No command matching ${interaction.commandName} was found.`)
        return
      }

      try {
        await command.execute(interaction)
      } catch (error) {
        console.error(`Error executing ${interaction.commandName}:`, error)
        const replyMethod = interaction.replied || interaction.deferred ? "followUp" : "reply"
        await interaction[replyMethod]({
          content: "There was an error while executing this command!",
          ephemeral: true,
        })
      }
    }

    // Handle select menu interactions
    if (interaction.isStringSelectMenu()) {
      if (interaction.customId.startsWith("queue_status_")) {
        await handleQueueStatusUpdate(interaction)
      } else if (interaction.customId === "queue_service_select") {
        await handleQueueServiceSelect(interaction)
      } else if (interaction.customId === "queue_admin_service_select") {
        await handleQueueAdminServiceSelect(interaction)
      } else if (interaction.customId === "ticket_type_select") {
        await handleTicketTypeSelect(interaction)
      }
    }

    // Handle button interactions
    if (interaction.isButton()) {
      if (interaction.customId.startsWith("queue_join_")) {
        await handleQueueJoin(interaction)
      } else if (interaction.customId.startsWith("queue_leave_")) {
        await handleQueueLeave(interaction)
      } else if (interaction.customId.startsWith("queue_admin_complete_")) {
        await handleQueueComplete(interaction)
      } else if (interaction.customId.startsWith("queue_admin_remove_")) {
        await handleQueueRemove(interaction)
      } else if (interaction.customId === "ticket_close") {
        await handleTicketClose(interaction)
      } else if (interaction.customId === "ticket_confirm_close") {
        await handleTicketConfirmClose(interaction)
      } else if (interaction.customId === "ticket_transcript") {
        await handleTicketTranscript(interaction)
      } else if (interaction.customId === "ticket_order") {
        await handleTicketOrderClick(interaction)
      } else if (interaction.customId === "ticket_report") {
        await handleTicketReportClick(interaction)
      } else if (interaction.customId === "ticket_others") {
        await handleTicketOthersClick(interaction)
      } else if (interaction.customId === "order_confirm_yes") {
        await handleOrderConfirmYes(interaction)
      } else if (interaction.customId === "order_confirm_no") {
        await handleOrderConfirmNo(interaction)
      } else if (interaction.customId.startsWith("payment_")) {
        await handlePaymentMethodSelect(interaction)
      } else if (interaction.customId === "verify_start") {
        await handleVerifyStart(interaction)
      } else if (interaction.customId === "verify_submit") {
        await handleVerifySubmit(interaction)
      } else if (interaction.customId === "order_form_start") {
        await handleOrderFormStart(interaction)
      }
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId === "ticket_modal_report") {
        await handleReportModalSubmit(interaction)
      } else if (interaction.customId === "ticket_modal_others") {
        await handleOthersModalSubmit(interaction)
      } else if (interaction.customId.startsWith("ticket_modal_")) {
        await handleTicketModalSubmit(interaction)
      } else if (interaction.customId === "captcha_modal") {
        await handleCaptchaModalSubmit(interaction)
      }
    }
  },
}

async function handleQueueServiceSelect(interaction) {
  const service = interaction.values[0]
  const serviceName = getServiceName(service)

  const queue = queueModel.getAllService(service, interaction.guildId)
  const userPosition = queueModel.getServicePosition(interaction.user.id, service, interaction.guildId)

  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue`).setColor(0x5865f2).setTimestamp()

  if (queue.length === 0) {
    embed.setDescription("The queue is currently empty.")
  } else {
    const queueList = queue
      .slice(0, 10)
      .map((entry) => `**${entry.position}.** <@${entry.user_id}>`)
      .join("\n")
    embed.setDescription(queueList)
    embed.setFooter({ text: `Total in queue: ${queue.length}` })
  }

  if (userPosition) {
    embed.addFields({
      name: "Your Position",
      value: `You are currently #${userPosition.position} in the queue`,
      inline: false,
    })
  }

  const buttons = new ActionRowBuilder()

  if (userPosition) {
    buttons.addComponents(
      new ButtonBuilder().setCustomId(`queue_leave_${service}`).setLabel("Leave Queue").setStyle(ButtonStyle.Danger),
    )
  } else {
    buttons.addComponents(
      new ButtonBuilder().setCustomId(`queue_join_${service}`).setLabel("Join Queue").setStyle(ButtonStyle.Success),
    )
  }

  await interaction.update({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueAdminServiceSelect(interaction) {
  const service = interaction.values[0]
  const serviceName = getServiceName(service)

  const queue = queueModel.getAllService(service, interaction.guildId)

  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue (Admin View)`).setColor(0xed4245).setTimestamp()

  if (queue.length === 0) {
    embed.setDescription("The queue is currently empty.")
    await interaction.update({
      embeds: [embed],
      components: [],
    })
    return
  }

  const queueList = queue.map((entry) => `**${entry.position}.** <@${entry.user_id}> (ID: ${entry.user_id})`).join("\n")
  embed.setDescription(queueList)
  embed.setFooter({ text: `Total in queue: ${queue.length}` })

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue_admin_complete_${service}`)
      .setLabel("Complete First")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`queue_admin_remove_${service}`)
      .setLabel("Remove First")
      .setStyle(ButtonStyle.Danger),
  )

  await interaction.update({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueJoin(interaction) {
  const service = interaction.customId.replace("queue_join_", "")
  const serviceName = getServiceName(service)

  // Check if user is already in queue
  const existing = queueModel.getServicePosition(interaction.user.id, service, interaction.guildId)
  if (existing) {
    await interaction.reply({
      content: "You are already in this queue!",
      ephemeral: true,
    })
    return
  }

  queueModel.joinService(interaction.guildId, service, interaction.user.id, interaction.user.tag)
  const position = queueModel.getServicePosition(interaction.user.id, service, interaction.guildId)

  await interaction.reply({
    content: `You have joined the **${serviceName}** queue at position #${position.position}`,
    ephemeral: true,
  })

  // Update the original message
  const queue = queueModel.getAllService(service, interaction.guildId)
  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue`).setColor(0x5865f2).setTimestamp()

  const queueList = queue
    .slice(0, 10)
    .map((entry) => `**${entry.position}.** <@${entry.user_id}>`)
    .join("\n")
  embed.setDescription(queueList)
  embed.setFooter({ text: `Total in queue: ${queue.length}` })

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`queue_leave_${service}`).setLabel("Leave Queue").setStyle(ButtonStyle.Danger),
  )

  await interaction.message.edit({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueLeave(interaction) {
  const service = interaction.customId.replace("queue_leave_", "")
  const serviceName = getServiceName(service)

  const removed = queueModel.leaveService(interaction.guildId, service, interaction.user.id)

  if (removed === 0) {
    await interaction.reply({
      content: "You are not in this queue!",
      ephemeral: true,
    })
    return
  }

  queueModel.updatePositionsService(interaction.guildId, service)

  await interaction.reply({
    content: `You have left the **${serviceName}** queue.`,
    ephemeral: true,
  })

  // Update the original message
  const queue = queueModel.getAllService(service, interaction.guildId)
  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue`).setColor(0x5865f2).setTimestamp()

  if (queue.length === 0) {
    embed.setDescription("The queue is currently empty.")
  } else {
    const queueList = queue
      .slice(0, 10)
      .map((entry) => `**${entry.position}.** <@${entry.user_id}>`)
      .join("\n")
    embed.setDescription(queueList)
    embed.setFooter({ text: `Total in queue: ${queue.length}` })
  }

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`queue_join_${service}`).setLabel("Join Queue").setStyle(ButtonStyle.Success),
  )

  await interaction.message.edit({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueComplete(interaction) {
  if (!interaction.memberPermissions.has("ManageGuild")) {
    await interaction.reply({
      content: "You don't have permission to use this!",
      ephemeral: true,
    })
    return
  }

  const service = interaction.customId.replace("queue_admin_complete_", "")
  const serviceName = getServiceName(service)

  const queue = queueModel.getAllService(service, interaction.guildId)
  if (queue.length === 0) {
    await interaction.reply({
      content: "The queue is empty!",
      ephemeral: true,
    })
    return
  }

  const first = queue[0]
  queueModel.completeService(interaction.guildId, service)
  queueModel.updatePositionsService(interaction.guildId, service)

  await interaction.reply({
    content: `Marked <@${first.user_id}> as completed in **${serviceName}** queue.`,
    ephemeral: true,
  })

  // Update the display
  const updatedQueue = queueModel.getAllService(service, interaction.guildId)
  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue (Admin View)`).setColor(0xed4245).setTimestamp()

  if (updatedQueue.length === 0) {
    embed.setDescription("The queue is currently empty.")
    await interaction.message.edit({
      embeds: [embed],
      components: [],
    })
    return
  }

  const queueList = updatedQueue
    .map((entry) => `**${entry.position}.** <@${entry.user_id}> (ID: ${entry.user_id})`)
    .join("\n")
  embed.setDescription(queueList)
  embed.setFooter({ text: `Total in queue: ${updatedQueue.length}` })

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue_admin_complete_${service}`)
      .setLabel("Complete First")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`queue_admin_remove_${service}`)
      .setLabel("Remove First")
      .setStyle(ButtonStyle.Danger),
  )

  await interaction.message.edit({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueRemove(interaction) {
  if (!interaction.memberPermissions.has("ManageGuild")) {
    await interaction.reply({
      content: "You don't have permission to use this!",
      ephemeral: true,
    })
    return
  }

  const service = interaction.customId.replace("queue_admin_remove_", "")
  const serviceName = getServiceName(service)

  const queue = queueModel.getAllService(service, interaction.guildId)
  if (queue.length === 0) {
    await interaction.reply({
      content: "The queue is empty!",
      ephemeral: true,
    })
    return
  }

  const first = queue[0]
  queueModel.leaveService(interaction.guildId, service, first.user_id)
  queueModel.updatePositionsService(interaction.guildId, service)

  await interaction.reply({
    content: `Removed <@${first.user_id}> from **${serviceName}** queue.`,
    ephemeral: true,
  })

  // Update the display
  const updatedQueue = queueModel.getAllService(service, interaction.guildId)
  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue (Admin View)`).setColor(0xed4245).setTimestamp()

  if (updatedQueue.length === 0) {
    embed.setDescription("The queue is currently empty.")
    await interaction.message.edit({
      embeds: [embed],
      components: [],
    })
    return
  }

  const queueList = updatedQueue
    .map((entry) => `**${entry.position}.** <@${entry.user_id}> (ID: ${entry.user_id})`)
    .join("\n")
  embed.setDescription(queueList)
  embed.setFooter({ text: `Total in queue: ${updatedQueue.length}` })

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue_admin_complete_${service}`)
      .setLabel("Complete First")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`queue_admin_remove_${service}`)
      .setLabel("Remove First")
      .setStyle(ButtonStyle.Danger),
  )

  await interaction.message.edit({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueStatusUpdate(interaction) {
  const queueId = Number.parseInt(interaction.customId.replace("queue_status_", ""))
  const newStatus = interaction.values[0]

  try {
    // Restrict who can change queue status: only members with roles 'staff','admin','owner' or Administrators
    const member = interaction.member
    const hasRole = member.roles && member.roles.cache && member.roles.cache.some((r) => {
      const name = (r.name || "").toLowerCase()
      return name === "staff" || name === "admin" || name === "owner"
    })
    const isAdminPerm = member.permissions && member.permissions.has && member.permissions.has(PermissionFlagsBits.Administrator)
    if (!hasRole && !isAdminPerm) {
      await interaction.reply({ content: "You don't have permission to change queue status.", flags: [4096] })
      return
    }
    // Get queue entry
    const queueEntry = queueModel.getById(queueId)

    if (!queueEntry) {
      await interaction.reply({
        content: "Queue entry not found!",
        flags: [4096],
      })
      return
    }

    console.log(`[v0] Queue entry found:`, {
      id: queueEntry.id,
      ticket_channel_id: queueEntry.ticket_channel_id,
      status: queueEntry.status,
    })

    // Update status in database
    queueModel.updateStatus(queueId, newStatus)

    // Update the embed
    const embed = EmbedBuilder.from(interaction.message.embeds[0])
    const description = embed.data.description.replace(/\*\*status\*\* : \w+/, `**status** : ${newStatus}`)
    embed.setDescription(description)

    await interaction.update({
      embeds: [embed],
      components: interaction.message.components,
    })

    // Move ticket channel to appropriate category (async, don't wait for this)
    if (queueEntry.ticket_channel_id) {
      console.log(`[v0] Emitting queueStatusUpdated for queue ${queueId}, status: ${newStatus}, channel: ${queueEntry.ticket_channel_id}`)
      interaction.client.emit("queueStatusUpdated", {
        guildId: interaction.guildId,
        client: interaction.client,
        queueId: queueId,
        newStatus: newStatus,
        ticketChannelId: queueEntry.ticket_channel_id,
      })
    } else {
      // Don't create a new ticket channel here. Log full queue entry to help diagnostics.
      console.warn(`[v0] No ticket_channel_id for queue ${queueId}. Queue entry:`, queueEntry)
      try {
        await interaction.followUp({ content: "Warning: this queue entry has no linked ticket channel. Please create a ticket first.", flags: [4096] })
      } catch (err) {
        // ignore followUp errors
      }
    }
  } catch (error) {
    console.error("[v0] Error updating queue status:", error)
    // Use followUp instead of reply since update has already responded
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: "Failed to update queue status.",
        flags: [4096],
      })
    }
  }
}

async function handleTicketTypeSelect(interaction) {
  const ticketType = interaction.values[0]

  const modal = new ModalBuilder()
    .setCustomId(`ticket_modal_${ticketType}`)
    .setTitle(`Create ${capitalizeFirst(ticketType)} Ticket`)

  const descriptionInput = new TextInputBuilder()
    .setCustomId("ticket_description")
    .setLabel("Description")
    .setPlaceholder("Please describe your issue or request in detail...")
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true)
    .setMinLength(10)
    .setMaxLength(1000)

  const row = new ActionRowBuilder().addComponents(descriptionInput)
  modal.addComponents(row)

  await interaction.showModal(modal)
}

async function handleTicketModalSubmit(interaction) {
  await interaction.deferReply({ ephemeral: true })

  const ticketType = interaction.customId.replace("ticket_modal_", "")
  const description = interaction.fields.getTextInputValue("ticket_description")

  try {
    // Create ticket category if it doesn't exist
    let category = interaction.guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildCategory && c.name === "Tickets",
    )

    if (!category) {
      category = await interaction.guild.channels.create({
        name: "Tickets",
        type: ChannelType.GuildCategory,
      })
    }

    // Create ticket channel
    const permissionOverwrites = [
      {
        id: interaction.guild.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: interaction.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      },
    ]

    // Add staff/admin/owner role permissions
    const staffRole = interaction.guild.roles.cache.find((r) => r.name.toLowerCase() === "staff")
    const adminRole = interaction.guild.roles.cache.find((r) => r.name.toLowerCase() === "admin")
    const ownerRole = interaction.guild.roles.cache.find((r) => r.name.toLowerCase() === "owner")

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

    const ticketChannel = await interaction.guild.channels.create({
      name: `ticket-${interaction.user.username}`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites,
    })

    // Create ticket in database
    const ticketNumber = ticketModel.create(
      interaction.guildId,
      interaction.user.id,
      interaction.user.tag,
      ticketType,
      description,
      ticketChannel.id,
    )

    orderModel.setState(ticketChannel.id, interaction.user.id, "awaiting_start", {})

    // Send initial message
    const embed = new EmbedBuilder()
      .setTitle("Order Ticket")
      .setDescription(
        `${interaction.user}, your ticket has been created.\n\n` +
          `Please describe your order and staff will assist you shortly.\n\n` +
          `${new Date().toLocaleString()}`,
      )
      .setColor(0x5865f2)

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket_close").setLabel("Close Ticket").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId("order_form_start").setLabel("order form").setStyle(ButtonStyle.Secondary),
    )

    await ticketChannel.send({ embeds: [embed], components: [buttons] })

    await interaction.editReply({
      content: `Your order ticket has been created: ${ticketChannel}`,
    })
  } catch (error) {
    console.error("Error creating ticket:", error)
    await interaction.editReply({
      content: "Failed to create ticket. Please try again later.",
    })
  }
}

async function handleTicketClose(interaction) {
  // Safety check: ensure we have a channel
  if (!interaction.channel || !interaction.channel.id) {
    await interaction.reply({
      content: "This command can only be used in a ticket channel!",
      ephemeral: true,
    })
    return
  }

  const ticket = ticketModel.getByChannelId(interaction.guildId, interaction.channel.id)

  if (!ticket) {
    await interaction.reply({
      content: "This is not a valid ticket channel!",
      ephemeral: true,
    })
    return
  }

  // Instead of immediately closing, show a 'STATUS: CLOSING' UI with action buttons
  const closingEmbed = new EmbedBuilder()
    .setTitle("STATUS: CLOSING")
    .setDescription(`Closing initiated by <@${interaction.user.id}>`)
    .setColor(0xed4245)
    .setTimestamp()

  const closingButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("ticket_transcript").setLabel("transcript").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("ticket_confirm_close").setLabel("close").setStyle(ButtonStyle.Danger),
  )

  try {
    // Edit the original message where the button was clicked to reflect closing status
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({ embeds: [closingEmbed], components: [closingButtons] })
    } else {
      await interaction.update({ embeds: [closingEmbed], components: [closingButtons] })
    }
  } catch (err) {
    // Fallback: send a reply if update fails
    try {
      await interaction.reply({ embeds: [closingEmbed], components: [closingButtons] })
    } catch (replyErr) {
      console.error("Error updating message to closing state:", replyErr)
    }
  }
}

async function handleTicketConfirmClose(interaction) {
  // Finalize close: same checks as original close handler
  if (!interaction.channel || !interaction.channel.id) {
    await interaction.reply({ content: "This command can only be used in a ticket channel!", ephemeral: true })
    return
  }

  const ticket = ticketModel.getByChannelId(interaction.guildId, interaction.channel.id)

  if (!ticket) {
    await interaction.reply({ content: "This is not a valid ticket channel!", ephemeral: true })
    return
  }

  const embed = new EmbedBuilder()
    .setTitle("Ticket Closed")
    .setDescription(`This ticket has been closed by <@${interaction.user.id}>`) 
    .setColor(0xed4245)
    .setTimestamp()

  // Inform the channel/message
  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({ embeds: [embed] })
    } else {
      await interaction.update({ embeds: [embed], components: [] })
    }
  } catch (err) {
    try {
      await interaction.reply({ embeds: [embed] })
    } catch (replyErr) {
      console.error("Error sending final close message:", replyErr)
    }
  }

  // Update database
  ticketModel.close(interaction.guildId, interaction.channel.id)

  // Archive channel after 5 seconds
  setTimeout(async () => {
    try {
      await interaction.channel.delete()
    } catch (error) {
      console.error("Error deleting ticket channel:", error)
    }
  }, 5000)
}

async function handleTicketTranscript(interaction) {
  // Simple acknowledgement for transcript request. Implement transcript generation as needed.
  try {
    await interaction.reply({ content: "Transcript generation requested. This may take a moment.", ephemeral: true })
  } catch (err) {
    console.error("Error replying to transcript request:", err)
  }
}

async function handleVerifyStart(interaction) {
  // Generate simple math captcha
  const num1 = Math.floor(Math.random() * 10) + 1
  const num2 = Math.floor(Math.random() * 10) + 1
  const answer = num1 + num2

  // Store answer temporarily (in production, use Redis or similar)
  if (!interaction.client.captchaAnswers) {
    interaction.client.captchaAnswers = new Map()
  }
  interaction.client.captchaAnswers.set(interaction.user.id, answer)

  // Create modal with captcha
  const modal = new ModalBuilder().setCustomId("captcha_modal").setTitle("Verification Captcha")

  const captchaInput = new TextInputBuilder()
    .setCustomId("captcha_answer")
    .setLabel(`What is ${num1} + ${num2}?`)
    .setPlaceholder("Enter the answer")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(3)

  const row = new ActionRowBuilder().addComponents(captchaInput)
  modal.addComponents(row)

  await interaction.showModal(modal)

  // Auto-clear answer after 2 minutes
  setTimeout(() => {
    interaction.client.captchaAnswers?.delete(interaction.user.id)
  }, 120000)
}

async function handleVerifySubmit(interaction) {
  if (!interaction.memberPermissions.has("ManageGuild")) {
    await interaction.reply({
      content: "You don't have permission to use this!",
      ephemeral: true,
    })
    return
  }

  const userAnswer = Number.parseInt(interaction.fields.getTextInputValue("captcha_answer"))
  const correctAnswer = interaction.client.captchaAnswers?.get(interaction.user.id)

  if (!correctAnswer) {
    await interaction.reply({
      content: "Captcha expired! Please try again.",
      ephemeral: true,
    })
    return
  }

  if (userAnswer !== correctAnswer) {
    await interaction.reply({
      content: "Incorrect answer! Please try again.",
      ephemeral: true,
    })
    return
  }

  // Correct answer - verify user
  interaction.client.captchaAnswers.delete(interaction.user.id)

  // Check if already verified
  if (verificationModel.isVerified(interaction.user.id)) {
    await interaction.reply({
      content: "You are already verified!",
      ephemeral: true,
    })
    return
  }

  // Add to verified users
  verificationModel.add(interaction.user.id, interaction.user.tag)

  // Try to add verified role (if exists)
  try {
    const verifiedRole = interaction.guild.roles.cache.find((role) => role.name.toLowerCase() === "verified")
    if (verifiedRole) {
      await interaction.member.roles.add(verifiedRole)
    }
  } catch (error) {
    console.error("Error adding verified role:", error)
  }

  const embed = new EmbedBuilder()
    .setTitle("Verification Successful!")
    .setDescription("You have been successfully verified!")
    .setColor(0x57f287)
    .setTimestamp()

  await interaction.reply({
    embeds: [embed],
    ephemeral: true,
  })
}

async function handleCaptchaModalSubmit(interaction) {
  const userAnswer = Number.parseInt(interaction.fields.getTextInputValue("captcha_answer"))
  const correctAnswer = interaction.client.captchaAnswers?.get(interaction.user.id)

  if (!correctAnswer) {
    await interaction.reply({
      content: "Captcha expired! Please try again.",
      ephemeral: true,
    })
    return
  }

  if (userAnswer !== correctAnswer) {
    await interaction.reply({
      content: "Incorrect answer! Please try again.",
      ephemeral: true,
    })
    return
  }

  // Correct answer - verify user
  interaction.client.captchaAnswers.delete(interaction.user.id)

  // Check if already verified
  if (verificationModel.isVerified(interaction.user.id)) {
    await interaction.reply({
      content: "You are already verified!",
      ephemeral: true,
    })
    return
  }

  // Add to verified users
  verificationModel.add(interaction.user.id, interaction.user.tag)

  // Try to add verified role (if exists)
  try {
    const verifiedRole = interaction.guild.roles.cache.find((role) => role.name.toLowerCase() === "verified")
    if (verifiedRole) {
      await interaction.member.roles.add(verifiedRole)
    }
  } catch (error) {
    console.error("Error adding verified role:", error)
  }

  const embed = new EmbedBuilder()
    .setTitle("Verification Successful!")
    .setDescription("You have been successfully verified!")
    .setColor(0x57f287)
    .setTimestamp()

  await interaction.reply({
    embeds: [embed],
    ephemeral: true,
  })
}

function getServiceName(service) {
  const names = {
    graphic_design: "Graphic Design",
    video_editing: "Video Editing",
    web_development: "Web Development",
    content_writing: "Content Writing",
  }
  return names[service] || service
}

function capitalizeFirst(str) {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

async function handleTicketReportClick(interaction) {
  const guild = interaction.guild
  const user = interaction.user

  try {
    // Check if user already has an open report ticket
    const existingTicket = ticketModel.getByUserId(guild.id, user.id).find((t) => t.type === "report" && t.status === "open")
    if (existingTicket) {
      await interaction.reply({
        content: "You already have an open report ticket! Please close it before creating a new one.",
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    let category = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === "tickets")

    if (!category) {
      category = await guild.channels.create({
        name: "tickets",
        type: ChannelType.GuildCategory,
      })
    }

    const ticketCount = ticketModel.getNextNumber(guild.id)
    
    // Set up permission overwrites - users can only read, not send messages
    const permissionOverwrites = [
      {
        id: guild.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.ReadMessageHistory,
        ],
        deny: [PermissionFlagsBits.SendMessages],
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

    const ticketChannel = await guild.channels.create({
      name: `report-${user.username.toLowerCase()}-${ticketCount}`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites,
    })

    // Create ticket in database
    const ticketNumber = ticketModel.create(guild.id, user.id, user.tag, "report", "Report ticket", ticketChannel.id)

    // Send initial message
    const embed = new EmbedBuilder()
      .setTitle("Report Ticket")
      .setDescription(
        `${user}, your report ticket has been created.\n\n` +
          `Staff will review your report shortly.\n\n` +
          `Note: You cannot send messages in this channel. Only staff can respond.\n\n` +
          `${new Date().toLocaleString()}`,
      )
      .setColor(0xed4245)

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket_close").setLabel("Close Ticket").setStyle(ButtonStyle.Danger),
    )

    await ticketChannel.send({ embeds: [embed], components: [buttons] })

    // Ask for report details in modal
    const reportModal = new ModalBuilder()
      .setCustomId("ticket_modal_report")
      .setTitle("Submit Your Report")

    reportModal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("report_title")
          .setLabel("Report Title")
          .setPlaceholder("Brief title of your report")
          .setStyle(TextInputStyle.Short)
          .setRequired(true),
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("report_details")
          .setLabel("Report Details")
          .setPlaceholder("Detailed description of the issue")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true),
      ),
    )

    // Show the modal
    await interaction.showModal(reportModal)
  } catch (error) {
    console.error("Error creating report ticket:", error)
    await interaction.reply({
      content: "Failed to create ticket. Please try again later.",
      flags: MessageFlags.Ephemeral,
    })
  }
}

async function handleTicketOthersClick(interaction) {
  const guild = interaction.guild
  const user = interaction.user

  try {
    // Check if user already has an open other ticket
    const existingTicket = ticketModel.getByUserId(guild.id, user.id).find((t) => t.type === "others" && t.status === "open")
    if (existingTicket) {
      await interaction.reply({
        content: "You already have an open ticket! Please close it before creating a new one.",
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    let category = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === "tickets")

    if (!category) {
      category = await guild.channels.create({
        name: "tickets",
        type: ChannelType.GuildCategory,
      })
    }

    const ticketCount = ticketModel.getNextNumber(guild.id)
    
    // Set up permission overwrites - users can only read, not send messages
    const permissionOverwrites = [
      {
        id: guild.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.ReadMessageHistory,
        ],
        deny: [PermissionFlagsBits.SendMessages],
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

    const ticketChannel = await guild.channels.create({
      name: `other-${user.username.toLowerCase()}-${ticketCount}`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites,
    })

    // Create ticket in database
    const ticketNumber = ticketModel.create(guild.id, user.id, user.tag, "others", "Other ticket", ticketChannel.id)

    // Send initial message
    const embed = new EmbedBuilder()
      .setTitle("Other Request Ticket")
      .setDescription(
        `${user}, your ticket has been created.\n\n` +
          `(Claim prize, partnership, etc.)\n\n` +
          `Staff will review your request shortly.\n\n` +
          `Note: You cannot send messages in this channel. Only staff can respond.\n\n` +
          `${new Date().toLocaleString()}`,
      )
      .setColor(0x57f287)

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket_close").setLabel("Close Ticket").setStyle(ButtonStyle.Danger),
    )

    await ticketChannel.send({ embeds: [embed], components: [buttons] })

    // Ask for details in modal
    const otherModal = new ModalBuilder()
      .setCustomId("ticket_modal_others")
      .setTitle("Submit Your Request")

    otherModal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("other_title")
          .setLabel("Request Type")
          .setPlaceholder("e.g., Prize Claim, Partnership, etc.")
          .setStyle(TextInputStyle.Short)
          .setRequired(true),
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("other_details")
          .setLabel("Details")
          .setPlaceholder("Please provide details about your request")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true),
      ),
    )

    // Show the modal
    await interaction.showModal(otherModal)
  } catch (error) {
    console.error("Error creating other ticket:", error)
    await interaction.reply({
      content: "Failed to create ticket. Please try again later.",
      flags: MessageFlags.Ephemeral,
    })
  }
}

async function handleTicketOrderClick(interaction) {
  const guild = interaction.guild
  const user = interaction.user

  // Defer immediately before any async operations
  await interaction.deferReply({ flags: MessageFlags.Ephemeral })

  try {
    // Now check if user already has an open ticket
    const existingTicket = ticketModel.getByUserId(guild.id, user.id).find((t) => t.status === "open")
    if (existingTicket) {
      await interaction.editReply({
        content: "You already have an open ticket! Please close it before creating a new one.",
      })
      return
    }

    let category = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === "tickets")

    if (!category) {
      category = await guild.channels.create({
        name: "tickets",
        type: ChannelType.GuildCategory,
      })
    }

    const ticketCount = ticketModel.getNextNumber(guild.id)
    
    // Set up permission overwrites for staff/admin/owner roles
    const permissionOverwrites = [
      {
        id: guild.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: user.id,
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

    const ticketChannel = await guild.channels.create({
      name: `order-${user.username.toLowerCase()}-${ticketCount}`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites,
    })

    // Create ticket in database
    const ticketNumber = ticketModel.create(guild.id, user.id, user.tag, "order", "Order ticket", ticketChannel.id)

    orderModel.setState(ticketChannel.id, user.id, "awaiting_start", {})

    // Send initial message
    const embed = new EmbedBuilder()
      .setTitle("Order Ticket")
      .setDescription(
        `${user}, your ticket has been created.\n\n` +
          `Please describe your order and staff will assist you shortly.\n\n` +
          `${new Date().toLocaleString()}`,
      )
      .setColor(0x5865f2)

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket_close").setLabel("Close Ticket").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId("order_form_start").setLabel("order form").setStyle(ButtonStyle.Secondary),
    )

    await ticketChannel.send({ embeds: [embed], components: [buttons] })

    await interaction.editReply({
      content: `Your order ticket has been created: ${ticketChannel}`,
    })
  } catch (error) {
    console.error("Error creating order ticket:", error)
    await interaction.editReply({
      content: "Failed to create ticket. Please try again later.",
    })
  }
}

async function handleOrderConfirmYes(interaction) {
  const orderState = orderModel.getState(interaction.channel.id)
  if (!orderState || orderState.user_id !== interaction.user.id) {
    await interaction.reply({
      content: "This is not your order!",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  // Update state to confirmed
  orderModel.setState(interaction.channel.id, interaction.user.id, "confirmed", orderState.data)

  await interaction.reply(`**Order Confirmed. Please type \`.pay\`**`)
}

async function handleOrderConfirmNo(interaction) {
  const orderState = orderModel.getState(interaction.channel.id)
  if (!orderState || orderState.user_id !== interaction.user.id) {
    await interaction.reply({
      content: "This is not your order!",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  // Reset to start
  orderModel.setState(interaction.channel.id, interaction.user.id, "awaiting_start", {})

  await interaction.reply(
    `**Order cancelled. Let's start over.**\n\n**what item would you like to purchase?**\n*bobux , nboozt , decor, load , etc.*`,
  )
}

async function handlePaymentMethodSelect(interaction) {
  const orderState = orderModel.getState(interaction.channel.id)
  if (!orderState || orderState.user_id !== interaction.user.id) {
    await interaction.reply({
      content: "This is not your order!",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  const paymentMethod = interaction.customId.replace("payment_", "")

  const paymentData = paymentModel.getByMethod(paymentMethod)

  if (!paymentData) {
    await interaction.reply({
      content: `Payment method **${paymentMethod}** is not configured yet!`,
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  const embed = new EmbedBuilder().setTitle(`${paymentData.display_name} Payment`).setColor(0x007dfe)

  let description = ""
  if (paymentData.account_number) {
    description += `**${paymentData.account_number}**\n`
  }
  if (paymentData.account_name) {
    description += `**${paymentData.account_name}**\n`
  }
  if (paymentData.instructions) {
    description += `\n${paymentData.instructions}`
  }

  if (description) {
    embed.setDescription(description)
  }

  if (paymentData.qr_code_url) {
    embed.setImage(paymentData.qr_code_url)
  }

  const components = []
  if (paymentData.account_number) {
    const button = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`copy_${paymentMethod}_number`)
        .setLabel("copy number")
        .setStyle(ButtonStyle.Secondary),
    )
    components.push(button)
  }

  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({ embeds: [embed], components })
    } else {
      await interaction.reply({ embeds: [embed], components })
    }
  } catch (err) {
    console.error("[v0] Error sending payment method response:", err)
    try {
      if (!interaction.replied) {
        await interaction.reply({ content: "Unable to display payment method (interaction expired).", ephemeral: true })
      } else {
        await interaction.followUp({ content: "Unable to display payment method.", ephemeral: true })
      }
    } catch (err2) {
      console.error("[v0] Failed fallback reply for payment method:", err2)
    }
  }
}

async function handleOrderFormStart(interaction) {
  const channelId = interaction.channel.id
  const userId = interaction.user.id

  const orderState = orderModel.getState(channelId, userId)

  if (!orderState || orderState.state !== "awaiting_start") {
    await interaction.reply({
      content: "This order session has expired. Please create a new ticket.",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  // Update state to awaiting_item
  orderModel.setState(channelId, userId, "awaiting_item", orderState.data)

  // Ask first question
  await interaction.reply({
    content: "**what item would you like to purchase?**\n*bobux , nboozt , decor, load , etc.*",
  })
}
async function handleReportModalSubmit(interaction) {
  await interaction.deferReply({ ephemeral: true })

  try {
    const reportTitle = interaction.fields.getTextInputValue("report_title")
    const reportDetails = interaction.fields.getTextInputValue("report_details")

    // Get the channel and send the report details
    const channel = interaction.channel

    const reportEmbed = new EmbedBuilder()
      .setTitle(reportTitle)
      .setDescription(reportDetails)
      .setAuthor({ name: interaction.user.tag })
      .setColor(0xed4245)
      .setTimestamp()

    await channel.send({ embeds: [reportEmbed] })

    await interaction.editReply({
      content: "✓ Your report has been submitted. Staff will review it shortly.",
    })
  } catch (error) {
    console.error("Error submitting report:", error)
    await interaction.editReply({
      content: "Failed to submit report. Please try again.",
    })
  }
}

async function handleOthersModalSubmit(interaction) {
  await interaction.deferReply({ ephemeral: true })

  try {
    const requestType = interaction.fields.getTextInputValue("other_title")
    const requestDetails = interaction.fields.getTextInputValue("other_details")

    // Get the channel and send the request details
    const channel = interaction.channel

    const requestEmbed = new EmbedBuilder()
      .setTitle(requestType)
      .setDescription(requestDetails)
      .setAuthor({ name: interaction.user.tag })
      .setColor(0x57f287)
      .setTimestamp()

    await channel.send({ embeds: [requestEmbed] })

    await interaction.editReply({
      content: "✓ Your request has been submitted. Staff will review it shortly.",
    })
  } catch (error) {
    console.error("Error submitting request:", error)
    await interaction.editReply({
      content: "Failed to submit request. Please try again.",
    })
  }
}