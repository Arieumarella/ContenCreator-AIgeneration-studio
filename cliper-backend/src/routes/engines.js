import { Router } from 'express'
import { findEngineMeta } from '../services/engines/registry.js'
import { estimateStudioCost } from '../services/engines/pricing.js'
import {
  getEngineCatalogWithStatus,
  saveEngineConfig,
  clearEngineApiKey,
  testEngineConnection,
} from '../services/engines/index.js'

const router = Router()

router.get('/', async (req, res) => {
  try {
    const engines = await getEngineCatalogWithStatus(req.user.id)
    res.json({ engines })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar engine video: ' + err.message })
  }
})

router.post('/estimate', async (req, res) => {
  try {
    const estimate = estimateStudioCost(req.body || {})
    res.json({ estimate })
  } catch (err) {
    res.status(400).json({ error: 'Gagal menghitung estimasi biaya render: ' + err.message })
  }
})

router.put('/:provider', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findEngineMeta(provider)) {
      return res.status(404).json({ error: `Provider engine "${provider}" tidak ditemukan` })
    }

    const { apiKey, baseUrl, defaultModel, extraConfig, isEnabled } = req.body || {}
    const engine = await saveEngineConfig(provider, {
      apiKey,
      baseUrl,
      defaultModel,
      extraConfig,
      isEnabled,
    }, req.user.id)

    res.json({ success: true, engine })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan konfigurasi engine: ' + err.message })
  }
})

router.delete('/:provider/key', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findEngineMeta(provider)) {
      return res.status(404).json({ error: `Provider engine "${provider}" tidak ditemukan` })
    }

    const engine = await clearEngineApiKey(provider, req.user.id)
    res.json({ success: true, engine })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus API key engine: ' + err.message })
  }
})

router.post('/:provider/test', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findEngineMeta(provider)) {
      return res.status(404).json({ valid: false, message: `Provider engine "${provider}" tidak ditemukan` })
    }

    const { apiKey, baseUrl, extraConfig } = req.body || {}
    const result = await testEngineConnection(provider, { apiKey, baseUrl, extraConfig }, req.user.id)
    res.json(result)
  } catch (err) {
    res.status(500).json({ valid: false, message: err.message })
  }
})

export default router
