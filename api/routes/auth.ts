import { Router } from 'express'
import { adoService } from '../services/ado.js'
import { prisma } from '../lib/prisma.js'

const router = Router()

router.post('/validate', async (req, res) => {
  const { organization, patToken: sentPat } = req.body as { organization?: string; patToken?: string };
  // Blank PAT field = validate the stored one
  const patToken = sentPat || (await prisma.monitoringConfig.findFirst())?.patToken;
  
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
