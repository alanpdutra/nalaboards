import { Router } from 'express'
import { sendError } from '../lib/http.js'
import { pollingService } from '../services/polling.js'

const router = Router()

router.post('/', async (_req, res) => {
    try {
        const { errors } = await pollingService.pollAllConfigs(true); // Manual sync
        if (errors.length > 0) {
            res.status(502).json({ success: false, error: errors.join(' | ') });
            return;
        }
        res.json({ success: true, message: 'Polling completed' });
    } catch (error) {
        sendError(res, error);
    }
});

export default router;
