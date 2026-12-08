const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const authMiddleware = require("./middleware/authMiddleware");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const Menu = require("./models/Menu");
require("dotenv").config();

const connectDb = require("./config/db");
const User = require("./models/User")

const app = express();
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});
connectDb();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
    res.send("welcome to Restauran backend");
});


app.post("/api/signup", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "Please fill all fields"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        let existingUser = await User.findOne({
            email: normalizedEmail
        });

        if (existingUser && existingUser.emailVerified) {
            return res.status(400).json({
                message: "Email already exists"
            });
        }

        const otp = crypto.randomInt(100000, 1000000).toString();

        const hashedOTP = crypto
            .createHash("sha256")
            .update(otp)
            .digest("hex");

        const hashedPassword = await bcrypt.hash(password, 10);

        if (existingUser) {
            existingUser.name = name;
            existingUser.password = hashedPassword;
            existingUser.emailVerified = false;
            existingUser.signupOTP = hashedOTP;
            existingUser.signupOTPExpiry = new Date(Date.now() + 5 * 60 * 1000);
        } else {
            existingUser = new User({
                name,
                email: normalizedEmail,
                password: hashedPassword,
                emailVerified: false,
                signupOTP: hashedOTP,
                signupOTPExpiry: new Date(Date.now() + 5 * 60 * 1000)
            });
        }

        await existingUser.save();

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: normalizedEmail,
            subject: "Royal Bites - Email Verification",
            text: `Your Royal Bites verification OTP is ${otp}. It is valid for 5 minutes.`
        });

        res.status(200).json({
            message: "Verification OTP sent successfully"
        });

    } catch (error) {
        console.error("Signup error:", error);

        res.status(500).json({
            message: "Could not send verification OTP"
        });
    }
});

app.post("/api/verify-signup-otp", async (req, res) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return res.status(400).json({
                message: "Email and OTP are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await User.findOne({
            email: normalizedEmail
        });

        if (!existingUser) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        if (existingUser.emailVerified) {
            return res.status(400).json({
                message: "Email is already verified"
            });
        }

        const hashedOTP = crypto
            .createHash("sha256")
            .update(otp)
            .digest("hex");

        if (
            existingUser.signupOTP !== hashedOTP ||
            existingUser.signupOTPExpiry < new Date()
        ) {
            return res.status(400).json({
                message: "Invalid or expired OTP"
            });
        }

        existingUser.emailVerified = true;
        existingUser.signupOTP = null;
        existingUser.signupOTPExpiry = null;

        await existingUser.save();

        return res.status(200).json({
            message: "Email verified successfully"
        });

    } catch (error) {
        console.error("OTP verification error:", error);

        return res.status(500).json({
            message: "OTP verification failed"
        });
    }
});



app.post("/api/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                message: "Please fill all fields"
            })
        }

        const existingUser = await User.findOne({
            email: username.trim().toLowerCase()
        });

        if (!existingUser) {
            return res.status(401).json({
                message: "Invalid Username or password"
            })
        }

        if (!existingUser.emailVerified){
            return res.status(403)({
                message: "Please verify email before Login"
            });
        }

        const isPasswordMatch = await bcrypt.compare(
            password,
            existingUser.password
        );

        if (!isPasswordMatch) {
            return res.status(401).json({
                message: "Invalid Username or password"
            });
        }

        const token = jwt.sign(
            { userId: existingUser._id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.status(200).json({
            message: "Login successful",
            token: token
        });

    } catch (error) {
        console.error("login error", error);

        res.status(500).json({
            message: "Internal server error"
        });
    }
});

app.post("/api/forgot-password", async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                message: "Email is required"
            });
        }

        const existingUser = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (!existingUser) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        const otp = crypto.randomInt(100000, 1000000).toString();

        existingUser.resetOTP = crypto
            .createHash("sha256")
            .update(otp)
            .digest("hex");

        existingUser.resetOTPExpiry = new Date(Date.now() + 5 * 60 * 1000);

        await existingUser.save();

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: email,
            subject: "Restaurant Website - Password Reset OTP",
            text: `Your password reset OTP is ${otp}. It is valid for 5 minutes.`
        });

        res.status(200).json({
            message: "OTP generated successfully"
        });

    } catch (error) {
        console.error("Forgot password error:", error);

        res.status(500).json({
            message: "Internal server error"
        });
    }
});

app.post("/api/verify-otp", async (req, res) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return res.status(400).json({
                message: "Email and OTP are required"
            });
        }

        const existingUser = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (!existingUser) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        const hashedOTP = crypto
            .createHash("sha256")
            .update(otp)
            .digest("hex");

        if (!existingUser.resetOTP || existingUser.resetOTP !== hashedOTP) {
            return res.status(400).json({
                message: "Invalid OTP"
            });
        }

        if (Date.now() > existingUser.resetOTPExpiry) {
            return res.status(400).json({
                message: "OTP expired"
            });
        }

        existingUser.resetVerified = true;
        await existingUser.save();

        res.status(200).json({
            message: "OTP verified successfully"
        });

    } catch (error) {
        console.error("OTP verification error:", error);

        res.status(500).json({
            message: "Internal server error"
        });
    }
});

app.post("/api/reset-password", async (req, res) => {
    try {
        const { email, newPassword } = req.body;

        if (!email || !newPassword) {
            return res.status(400).json({
                message: "Email and new password are required"
            });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters"
            });
        }

        const existingUser = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (!existingUser) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        if (!existingUser.resetVerified) {
            return res.status(400).json({
                message: "Please verify OTP first"
            });
        }

        if (
            !existingUser.resetOTPExpiry ||
            Date.now() > existingUser.resetOTPExpiry.getTime()
        ) {
            return res.status(400).json({
                message: "OTP expired. Please request a new OTP"
            });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);

        existingUser.password = hashedPassword;
        existingUser.resetOTP = null;
        existingUser.resetOTPExpiry = null;
        existingUser.resetVerified = false;

        await existingUser.save();

        res.status(200).json({
            message: "Password reset successfully"
        });

    } catch (error) {
        console.error("Reset password error:", error);

        res.status(500).json({
            message: "Internal server error"
        });
    }
});

const PORT = process.env.PORT || 5000

app.get("/api/profile", authMiddleware, (req, res) => {
    res.status(200).json({
        message: "Profile accessed successfully",
        user: req.user
    });
});


app.post("/api/menu", async (req, res) => {
    try {
        const { name, description, price, image, category } = req.body;

        const newDish = new Menu({
            name,
            description,
            price,
            image,
            category
        });

        await newDish.save();

        res.status(201).json({
            message: "Dish added successfully",
            dish: newDish
        });

    } catch (error) {
        res.status(500).json({
            message: "Could not add dish",
            error: error.message
        });
    }
});

app.get("/api/menu", async (req, res) => {
    try {
        const dishes = await Menu.find();

        res.status(200).json({
            message: "Menu fetched successfully",
            dishes
        });

    } catch (error) {
        res.status(500).json({
            message: "Could not fetch menu",
            error: error.message
        });
    }
});


app.put("/api/menu/:id", async (req, res) => {
    try {
        const updatedDish = await Menu.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        );

        if (!updatedDish) {
            return res.status(404).json({
                message: "Dish not found"
            });
        }

        res.status(200).json({
            message: "Dish updated successfully",
            dish: updatedDish
        });

    } catch (error) {
        res.status(500).json({
            message: "Could not update dish",
            error: error.message
        });
    }
});


app.delete("/api/menu/:id", async (req, res) => {
    try {
        const deletedDish = await Menu.findByIdAndDelete(
            req.params.id
        );

        if (!deletedDish) {
            return res.status(404).json({
                message: "Dish not found"
            });
        }

        res.status(200).json({
            message: "Dish deleted successfully",
            dish: deletedDish
        });

    } catch (error) {
        res.status(500).json({
            message: "Could not delete dish",
            error: error.message
        });
    }
});



app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

