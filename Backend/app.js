import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

const corsOptions = {
  origin: [
    'http://localhost:5173',
    'https://kmm-xwrn.vercel.app',
    'https://panel.kmmcollege.edu.in',
    'https://admissions.kmmcollege.edu.in/enquiry'
  ],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));
app.use(helmet());
app.use('/api/admin/meta', express.json({ limit: '500kb' }));
app.use('/api/meta/webhook', express.json({ limit: '500kb' }));
app.use(express.json({ limit: '20kb' }));

app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

export default app;
