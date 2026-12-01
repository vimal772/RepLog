import 'dotenv/config'
import express from 'express'
import cors from 'cors'

import router from './auth/signup.js';
import profileRouter from './routes/profile.js';
import workoutRoute from './routes/workout.js';
import { authMiddleware } from './middleware/authMiddleware.js';

const app = express()
const PORT = process.env.PORT || 3821

const corsOptions = {
    origin: /*'http://localhost:5173'*/'*',
    optionsSuccessStatus: 200
}

app.use(cors(corsOptions))
app.use(express.json())

app.get('/', (req, res) => {
    res.send('Hello, Express')
})

app.get('/api/health', (req, res) => {
    res.send({
        status: 'ok',
        message: 'RepLog is running'
    })
})

app.get('/api/auth/me', authMiddleware, (req, res) => {
    res.send({
        status: 'ok',
        message: 'Authorized'
    })
})

//roues
app.use('/api/profile', profileRouter)
app.use('/api/auth/', router)
app.use('/api/workouts', workoutRoute)

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});