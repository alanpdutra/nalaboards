import { Router, type Request, type Response } from 'express'
import { pollingService } from '../services/polling.js'

const router = Router()

router.post('/', async (req: Request, res: Response): Promise<void> => {
    try {
        const { errors } = await pollingService.pollAllConfigs(true); // Manual sync
        if (errors.length > 0) {
            res.status(502).json({ success: false, error: errors.join(' | ') });
            return;
        }
        res.json({ success: true, message: 'Polling completed' });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

export default router;
