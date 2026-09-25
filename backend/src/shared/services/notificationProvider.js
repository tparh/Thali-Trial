/**
 * In-process notification service provider abstraction.
 * For MVP, logs notification details in structured format.
 */
export const sendNotification = async (notification) => {
  const { type, recipientId, title, message, metadata } = notification;

  console.log(`[NOTIFICATION SERVICE] Sending ${type} to user ${recipientId}: "${title}" - ${message}`);
  if (metadata) {
    console.log(`[NOTIFICATION METADATA] ${JSON.stringify(metadata)}`);
  }

  return {
    success: true,
    sentAt: new Date().toISOString()
  };
};
