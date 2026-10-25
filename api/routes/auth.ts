import { Router, type Request, type Response } from 'express'
import { adoService } from '../services/ado.js'
import { prisma } from '../lib/prisma.js'

const router = Router()

router.post('/validate', async (req: Request, res: Response): Promise<void> => {
  const { organization } = req.body;
  // Blank PAT field = validate the stored one
  const patToken = req.body.patToken || (await prisma.monitoringConfig.findFirst())?.patToken;
  
  if (!organization || !patToken) {
    res.status(400).json({ valid: false, message: 'Organization and PAT are required' });
    return;
  }

  const isValid = await adoService.validatePat(organization, patToken);
  
  if (isValid) {
      res.json({ valid: true });
  } else {
      res.json({ valid: false, message: 'Invalid PAT or Organization' });
  }
})

export default router
