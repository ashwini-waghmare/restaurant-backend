const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },

    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },

    password: {
        type: String,
        required: true,
    },

    resetOTP: {
       type: String,
       default: null
    },

    resetOTPExpiry: {
        type: Date,
        default: null
    },

    resetVerified: {
        type: Boolean,
        default: false
    }
},{timestamps: true});

const User = mongoose.model("User",userSchema);

module.exports = User;