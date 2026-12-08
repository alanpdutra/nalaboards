import { Router, type Request, type Response } from 'express';
import { logger, type LogEntry } from '../services/logger.js';

const router = Router();

router.get('/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendLog = (log: LogEntry) => {
        res.write(`data: ${JSON.stringify(log)}\n\n`);
    };

    logger.on('log', sendLog);

    // Keep alive
    const interval = setInterval(() => {
        res.write(': keep-alive\n\n');
    }, 15000);

    req.on('close', () => {
        logger.off('log', sendLog);
        clearInterval(interval);
        res.end();
    });
});

export default router;
