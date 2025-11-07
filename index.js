// --- 1. IMPORT CÁC THƯ VIỆN CẦN THIẾT ---
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
// const mongoose = require('mongoose'); // ⚠️ ĐÃ XÓA

// --- 2. CÀI ĐẶT SERVER ---
const app = express();
const PORT = 4000;

// --- 3. CÀI ĐẶT MIDDLEWARE ---
app.use(cors());
app.use(express.json());

// --- 4. KẾT NỐI DATABASE (ĐÃ XÓA) ---
// (Toàn bộ code mongoose.connect và UserSchema đã bị xóa)

// --- 5. "DATABASE" GIẢ LẬP (DÙNG MẢNG) ---
let users = []; // ⚠️ SỬ DỤNG LẠI MẢNG (SẼ BỊ RESET KHI TẮT SERVER)
let userIdCounter = 1;

const JWT_SECRET = "day_la_mot_chuoi_bi_mat_rat_dai_va_khong_doan_duoc";

// --- 6. CÁC BIẾN MÔI TRƯỜNG/KHÓA BÍ MẬT (GIỮ NGUYÊN) ---
const WEATHER_API_KEY = "bdb596f7ea1c48679ec110432250711";
const WEATHER_API_URL = 'https://api.weatherapi.com/v1/forecast.json';

// --- 7. CÁC HÀM HỖ TRỢ (GIỮ NGUYÊN) ---
const mapConditionToClass = (code) => {
    if (code === 1000) return 'sunny';
    if (code >= 1180 && code <= 1201) return 'rainy';
    if (code >= 1063 && code <= 1072) return 'rainy';
    if (code === 1003 || code === 1006 || code === 1009) return 'cloudy';
    if (code === 1273 || code === 1276) return 'stormy';
    if (code >= 1204 && code <= 1237) return 'cold';
    return 'cloudy';
};

const getIconUrl = (iconUrl) => {
    return `https:${iconUrl}`;
};

// --- 8. CẬP NHẬT API ENDPOINTS (DÙNG MẢNG) ---

/**
 * API ĐĂNG KÝ (REGISTER)
 * (Cập nhật để dùng mảng)
 */
app.post('/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // 2. Kiểm tra email (Tìm trong mảng)
        const existingUser = users.find(u => u.email === email);
        if (existingUser) {
            return res.status(400).json({ message: "Email này đã được đăng ký." });
        }

        // 3. Băm mật khẩu
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // 4. Tạo người dùng mới
        const newUser = {
            id: userIdCounter++,
            username: username,
            email: email,
            password: hashedPassword // Lưu mật khẩu đã băm
        };

        // 5. Lưu vào mảng
        users.push(newUser);

        console.log("Database Users hien tai:", users);
        res.status(201).json({ message: "Đăng ký thành công! Vui lòng đăng nhập." });

    } catch (error) {
        res.status(500).json({ message: "Lỗi server", error: error.message });
    }
});

/**
 * API ĐĂNG NHẬP (LOGIN)
 * (Cập nhật để dùng mảng)
 */
app.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // 2. Tìm người dùng trong mảng
        const user = users.find(u => u.email === email);
        if (!user) {
            return res.status(400).json({ message: "Sai email hoặc mật khẩu." });
        }

        // 3. So sánh mật khẩu
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: "Sai email hoặc mật khẩu." });
        }

        // 4. Tạo Token
        const token = jwt.sign(
            { id: user.id, email: user.email },
            JWT_SECRET,
            { expiresIn: '1h' }
        );

        // 5. Trả về Token
        res.status(200).json({
            message: "Đăng nhập thành công",
            token: token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email
            }
        });

    } catch (error) {
        res.status(500).json({ message: "Lỗi server", error: error.message });
    }
});

/**
 * API LẤY DỮ LIỆU THỜI TIẾT
 * (Giữ nguyên, không thay đổi)
 */
app.get('/weather', async (req, res) => {
    // ⚠️ Chỗ này là 'q' (query) chứ không phải 'city'
    const { q } = req.query;

    if (!q) {
        return res.status(400).json({ message: "Vui lòng cung cấp tên thành phố (q)." });
    }

    try {
        const response = await axios.get(WEATHER_API_URL, {
            params: {
                key: WEATHER_API_KEY,
                q: q, // Lấy query từ React (có thể là "Hanoi" hoặc "lat,lng")
                days: 10,
                aqi: 'no',
                alerts: 'no',
                lang: 'vi'
            }
        });

        const data = response.data;

        // --- BIẾN ĐỔI DỮ LIỆU ---
        const current = {
            city: data.location.name,
            description: data.current.condition.text,
            temp: Math.round(data.current.temp_c),
            humidity: data.current.humidity,
            icon: getIconUrl(data.current.condition.icon),
            conditionCode: mapConditionToClass(data.current.condition.code)
        };

        const currentHour = new Date(data.location.localtime).getHours();

        const todayHours = data.forecast.forecastday[0].hour
            .filter(hour => new Date(hour.time).getHours() >= currentHour)
            .map((hour, index) => ({
                time: index === 0 ? "Hiện tại" : `${new Date(hour.time).getHours()} giờ`,
                icon: getIconUrl(hour.condition.icon),
                humidity: hour.humidity,
                temp: Math.round(hour.temp_c)
            }));

        const remainingHoursNeeded = 24 - todayHours.length;

        const tomorrowHours = data.forecast.forecastday[1].hour
            .filter((hour, index) => index < remainingHoursNeeded)
            .map(hour => ({
                time: `${new Date(hour.time).getHours()} giờ`,
                icon: getIconUrl(hour.condition.icon),
                humidity: hour.humidity,
                temp: Math.round(hour.temp_c)
            }));

        const hourly = [...todayHours, ...tomorrowHours];

        const daily = data.forecast.forecastday.map((day, index) => ({
            day: index === 0 ? "Hôm nay" : new Date(day.date).toLocaleDateString('vi-VN', { weekday: 'short' }),
            icon: getIconUrl(day.day.condition.icon),
            humidity: day.day.avghumidity,
            temp_max: Math.round(day.day.maxtemp_c),
            temp_min: Math.round(day.day.mintemp_c)
        }));

        const today = {
            temp_max: daily[0].temp_max,
            temp_min: daily[0].temp_min
        };

        // Trả về dữ liệu đã biến đổi cho React
        res.status(200).json({ current, today, hourly, daily });

    } catch (error) {
        console.error("Lỗi gọi WeatherAPI:", error.response?.data || error.message);
        res.status(500).json({ message: "Lỗi khi lấy dữ liệu thời tiết từ API bên ngoài." });
    }
});


// --- 9. KHỞI CHẠY SERVER ---
app.listen(PORT, () => {
    console.log(`>> Backend server (chế độ KHÔNG DB) dang chay tai http://localhost:${PORT}`);
});