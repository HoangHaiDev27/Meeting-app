const mongoose = require('mongoose');

const aiStatusLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    status: {
      type: String,
      enum: ['focused', 'away', 'sleepy'],
      required: true,
    },
    meta: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AiStatusLog', aiStatusLogSchema);
