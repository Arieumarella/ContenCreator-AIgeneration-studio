import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
})

// Per-user API keys: localStorage keys are namespaced by the logged-in user id.
let _userId = ''
const KEY_NAMES = {
  openai: 'openai_api_key',
  deepseek: 'deepseek_api_key',
  groq: 'groq_api_key',
  googleTts: 'google_tts_api_key',
}

function storageKey(name) {
  return _userId ? `cliper:${_userId}:${name}` : name
}

function readStored(name) {
  try {
    return localStorage.getItem(storageKey(name)) || ''
  } catch {
    return ''
  }
}

function writeStored(name, value) {
  try {
    if (value) localStorage.setItem(storageKey(name), value)
    else localStorage.removeItem(storageKey(name))
  } catch {
    // ignore storage errors
  }
}

let _openaiKey = ''
let _deepseekKey = ''
let _groqKey = ''
let _googleTtsKey = ''

export const setApiUser = (userId) => {
  _userId = userId || ''
  _openaiKey = readStored(KEY_NAMES.openai)
  _deepseekKey = readStored(KEY_NAMES.deepseek)
  _groqKey = readStored(KEY_NAMES.groq)
  _googleTtsKey = readStored(KEY_NAMES.googleTts)
  window.dispatchEvent(new Event('cliper-keys-updated'))
}

export const clearApiUser = () => {
  _userId = ''
  _openaiKey = ''
  _deepseekKey = ''
  _groqKey = ''
  _googleTtsKey = ''
}

export const setOpenaiKey = (key) => {
  _openaiKey = key
  writeStored(KEY_NAMES.openai, key)
}

export const getOpenaiKey = () => _openaiKey

export const setDeepseekKey = (key) => {
  _deepseekKey = key
  writeStored(KEY_NAMES.deepseek, key)
}

export const getDeepseekKey = () => _deepseekKey

export const setGroqKey = (key) => {
  _groqKey = key
  writeStored(KEY_NAMES.groq, key)
}

export const getGroqKey = () => _groqKey

export const setGoogleTtsKey = (key) => {
  _googleTtsKey = key
  writeStored(KEY_NAMES.googleTts, key)
}

export const getGoogleTtsKey = () => _googleTtsKey

api.interceptors.request.use((config) => {
  if (_openaiKey) config.headers['x-openai-api-key'] = _openaiKey
  if (_deepseekKey) config.headers['x-deepseek-api-key'] = _deepseekKey
  if (_groqKey) config.headers['x-groq-api-key'] = _groqKey
  if (_googleTtsKey) config.headers['x-google-tts-api-key'] = _googleTtsKey
  return config
})

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error?.response?.status
    const url = error?.config?.url || ''
    if (status === 401 && !url.includes('/session/login') && !url.includes('/session/setup')) {
      window.dispatchEvent(new Event('cliper-unauthorized'))
    }
    return Promise.reject(error)
  }
)

// === SESSION / AUTH ===
export const getSessionBootstrap = () =>
  api.get('/session/bootstrap')

export const setupAdmin = (email, password, name) =>
  api.post('/session/setup', { email, password, name })

export const login = (email, password) =>
  api.post('/session/login', { email, password })

export const logout = () =>
  api.post('/session/logout')

export const getCurrentUser = () =>
  api.get('/session/me')

export const changePassword = (currentPassword, newPassword) =>
  api.post('/session/password', { currentPassword, newPassword })

// === ADMIN USER MANAGEMENT ===
export const getUsers = () =>
  api.get('/users')

export const createUser = (payload) =>
  api.post('/users', payload)

export const updateUser = (userId, payload) =>
  api.patch(`/users/${userId}`, payload)

export const resetUserPassword = (userId, newPassword) =>
  api.post(`/users/${userId}/password`, { newPassword })

export const deleteUser = (userId) =>
  api.delete(`/users/${userId}`)

export const testOpenaiKey = () =>
  api.post('/test-key/openai')

export const testDeepseekKey = () =>
  api.post('/test-key/deepseek')

export const testGroqKey = () =>
  api.post('/test-key/groq')

export const testGoogleTtsKey = () =>
  api.post('/test-key/google-tts')

export const submitYoutubeLink = (url, options = {}) =>
  api.post('/process/youtube', { url, ...options })

export const submitEssayPrompt = (prompt, options = {}) =>
  api.post('/process/essay', { prompt, ...options })


export const uploadVideo = (file, options = {}, onProgress) => {
  const form = new FormData()
  form.append('video', file)
  if (options.aspectRatio) form.append('aspectRatio', options.aspectRatio)
  if (options.clipCount !== undefined) form.append('clipCount', options.clipCount)
  if (options.useSubtitle !== undefined) form.append('useSubtitle', options.useSubtitle)
  if (options.deepseekModel) form.append('deepseekModel', options.deepseekModel)
  if (options.targetDuration) form.append('targetDuration', options.targetDuration)
  if (options.videoQuality) form.append('videoQuality', options.videoQuality)
  if (options.subtitleStyle) form.append('subtitleStyle', options.subtitleStyle)
  if (options.thumbnailStyle) form.append('thumbnailStyle', options.thumbnailStyle)
  if (options.reframeMode) form.append('reframeMode', options.reframeMode)
  if (options.useSceneCut !== undefined) form.append('useSceneCut', options.useSceneCut)
  if (options.userPrompt) form.append('userPrompt', options.userPrompt)
  if (options.useCoverIntro !== undefined) form.append('useCoverIntro', options.useCoverIntro)
  if (options.coverIntroDuration !== undefined) form.append('coverIntroDuration', options.coverIntroDuration)
  if (options.ttsEngine) form.append('ttsEngine', options.ttsEngine)
  if (options.ttsGender) form.append('ttsGender', options.ttsGender)
  if (options.voiceProfileId) form.append('voiceProfileId', options.voiceProfileId)
  if (options.brandId) form.append('brandId', options.brandId)
  if (options.productId) form.append('productId', options.productId)
  
  return api.post('/process/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: onProgress,
  })
}

export const getJobStatus = (jobId) =>
  api.get(`/jobs/${jobId}/status`)

export const getJobResult = (jobId) =>
  api.get(`/jobs/${jobId}/result`)

export const getJobs = (brandId = null) =>
  api.get('/jobs', { params: brandId ? { brandId } : undefined })

export const deleteJob = (jobId) =>
  api.delete(`/jobs/${jobId}`)


export const downloadClip = (jobId, clipIndex) =>
  api.get(`/jobs/${jobId}/download/${clipIndex}`, {
    responseType: 'blob',
  })

export const getCookiesInfo = () =>
  api.get('/cookies')

export const uploadCookies = (content) =>
  api.post('/cookies', { content })

// === BRAND / WORKSPACE ECOSYSTEM ENDPOINTS ===
export const getBrands = () =>
  api.get('/brands')

export const getBrandDetail = (brandId) =>
  api.get(`/brands/${brandId}`)

export const createBrand = (formDataOrObj) => {
  const isForm = formDataOrObj instanceof FormData
  return api.post('/brands', formDataOrObj, isForm ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined)
}

export const updateBrand = (brandId, formDataOrObj) => {
  const isForm = formDataOrObj instanceof FormData
  return api.put(`/brands/${brandId}`, formDataOrObj, isForm ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined)
}

export const deleteBrand = (brandId) =>
  api.delete(`/brands/${brandId}`)

export const getBrandAccounts = (brandId) =>
  api.get(`/brands/${brandId}/accounts`)

export const addBrandAccount = (brandId, payload) =>
  api.post(`/brands/${brandId}/accounts`, payload)

export const updateBrandAccount = (brandId, accountId, payload) =>
  api.put(`/brands/${brandId}/accounts/${accountId}`, payload)

export const deleteBrandAccount = (brandId, accountId) =>
  api.delete(`/brands/${brandId}/accounts/${accountId}`)

export const getBrandProducts = (brandId) =>
  api.get(`/brands/${brandId}/products`)

export const createBrandProduct = (brandId, formDataOrObj) => {
  const isForm = formDataOrObj instanceof FormData
  return api.post(`/brands/${brandId}/products`, formDataOrObj, isForm ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined)
}

export const updateBrandProduct = (brandId, productId, formDataOrObj) => {
  const isForm = formDataOrObj instanceof FormData
  return api.put(`/brands/${brandId}/products/${productId}`, formDataOrObj, isForm ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined)
}

export const deleteBrandProduct = (brandId, productId) =>
  api.delete(`/brands/${brandId}/products/${productId}`)

// === OAUTH2 ENDPOINTS ===
export const getAuthStatus = (session, brandId = null) =>
  api.get('/auth/status', { params: { ...(session ? { session } : {}), ...(brandId ? { brandId } : {}) } })

export const getCredentialsStatus = () =>
  api.get('/auth/credentials-status')

export const saveCredentials = (platform, clientId, clientSecret) =>
  api.post('/auth/credentials', { platform, clientId, clientSecret })

export const initiateAuth = async (platform, options = {}) => {
  const params = {}
  if (options.brandId) params.brandId = options.brandId
  if (options.accountId) params.accountId = options.accountId
  if (options.accountName) params.accountName = options.accountName
  if (options.accountHandle) params.accountHandle = options.accountHandle
  if (options.session) params.session = options.session

  const res = await api.get(`/auth/${platform}`, { params })
  if (res.data.redirectUrl) {
    window.location.href = res.data.redirectUrl
  }
  return res.data
}

// === PUBLISH ENDPOINTS ===
export const publishClip = (clipId, platform, privacyStatus = 'public', customCaption = null, brandAccountId = null) => {
  const body = { clipId, platform, privacyStatus }
  if (customCaption) body.customCaption = customCaption
  if (brandAccountId) body.brandAccountId = brandAccountId
  return api.post('/publish/share', body)
}

export const getPublishStatus = (clipId) =>
  api.get(`/publish/status/${clipId}`)

export const getPublishHistory = () =>
  api.get('/publish/history')

export const getPublishProgress = (clipId) =>
  api.get(`/publish/progress/${clipId}`)

// === STYLE LIBRARY & AI VIDEO ENGINES ENDPOINTS ===
export const getVideoStyles = (params = {}) =>
  api.get('/styles', { params })

export const getVideoStyle = (styleId) =>
  api.get(`/styles/${styleId}`)

export const createVideoStyle = (formDataOrObj) => {
  const isForm = formDataOrObj instanceof FormData
  return api.post('/styles', formDataOrObj, isForm ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined)
}

export const updateVideoStyle = (styleId, formDataOrObj) => {
  const isForm = formDataOrObj instanceof FormData
  return api.put(`/styles/${styleId}`, formDataOrObj, isForm ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined)
}

export const deleteVideoStyle = (styleId) =>
  api.delete(`/styles/${styleId}`)

export const regenerateStylePreview = (styleId) =>
  api.post(`/styles/${styleId}/regenerate-preview`)

export const getVideoEngines = () =>
  api.get('/engines')

export const saveVideoEngineConfig = (provider, payload) =>
  api.put(`/engines/${provider}`, payload)

export const clearVideoEngineKey = (provider) =>
  api.delete(`/engines/${provider}/key`)

export const testVideoEngine = (provider, payload = {}) =>
  api.post(`/engines/${provider}/test`, payload)

export const estimateStudioCost = (payload) =>
  api.post('/engines/estimate', payload)

// === AI VIDEO STUDIO & STORYBOARD ENDPOINTS ===
export const createStudioStoryboard = (payload) =>
  api.post('/studio/storyboard', payload)

export const getStudioJob = (jobId) =>
  api.get(`/studio/${jobId}`)

export const updateStudioScenes = (jobId, payload) =>
  api.put(`/studio/${jobId}/scenes`, payload)

export const renderStudioJob = (jobId) =>
  api.post(`/studio/${jobId}/render`)

// === POST & CAROUSEL STUDIO ENDPOINTS ===
export const getContentPosts = (brandId = null) =>
  api.get('/posts', { params: brandId ? { brandId } : undefined })

export const getContentPost = (postId) =>
  api.get(`/posts/${postId}`)

export const generateContentPost = (payload) =>
  api.post('/posts/generate', payload)

export const updateContentPost = (postId, payload) =>
  api.put(`/posts/${postId}`, payload)

export const renderContentPost = (postId) =>
  api.post(`/posts/${postId}/render`)

export const deleteContentPost = (postId) =>
  api.delete(`/posts/${postId}`)

// === PHASE 3: UNIVERSAL WORKSPACE ASSET LIBRARY & PEXELS STOCK ENDPOINTS ===
export const getWorkspaceAssets = (brandId = null, type = null, includeGlobal = false) =>
  api.get('/assets', {
    params: {
      ...(brandId ? { brandId } : {}),
      ...(type ? { type } : {}),
      ...(includeGlobal ? { includeGlobal: 'true' } : {}),
    },
  })

export const getWorkspaceAsset = (assetId) =>
  api.get(`/assets/${assetId}`)

export const uploadWorkspaceAssets = (files, brandId = null) => {
  const form = new FormData()
  if (brandId) form.append('brandId', brandId)
  for (const file of files) {
    form.append('files', file)
  }
  return api.post('/assets/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export const deleteWorkspaceAsset = (assetId) =>
  api.delete(`/assets/${assetId}`)

export const getStockConfig = () =>
  api.get('/assets/stock/config')

export const saveStockConfig = (apiKey) =>
  api.put('/assets/stock/config', { apiKey })

export const clearStockConfig = () =>
  api.delete('/assets/stock/config')

export const searchStockMedia = (params = {}) =>
  api.get('/assets/stock/search', { params })

export const importStockMedia = (payload) =>
  api.post('/assets/stock/import', payload)

// === PHASE 5: OMNICHANNEL AUTO-POSTING, SCHEDULER & INTEGRATIONS ===
export const getPublishSchedules = (params = {}) =>
  api.get('/schedules', { params })

export const previewPublishCampaign = (payload) =>
  api.post('/schedules/preview-campaign', payload)

export const createPublishCampaign = (payload) =>
  api.post('/schedules/campaign', payload)

export const updatePublishSchedule = (scheduleId, payload) =>
  api.put(`/schedules/${scheduleId}`, payload)

export const deletePublishSchedule = (scheduleId) =>
  api.delete(`/schedules/${scheduleId}`)

export const runPublishScheduleNow = (scheduleId) =>
  api.post(`/schedules/${scheduleId}/run-now`)

export const getAssistedPublishPack = (scheduleId) =>
  api.get(`/schedules/${scheduleId}/assisted-pack`)

export const sendScheduleToTelegram = (scheduleId, chatId = '') =>
  api.post(`/schedules/${scheduleId}/send-telegram`, chatId ? { chatId } : {})

export const getPublisherIntegrations = () =>
  api.get('/schedules/integrations')

export const savePublisherIntegration = (provider, payload) =>
  api.put(`/schedules/integrations/${provider}`, payload)

export const clearPublisherIntegrationKey = (provider) =>
  api.delete(`/schedules/integrations/${provider}/key`)

export const testPublisherIntegration = (provider, payload = {}) =>
  api.post(`/schedules/integrations/${provider}/test`, payload)

// === VOICE SAMPLE LIBRARY & AI VOICE CLONING ENDPOINTS ===
export const getVoiceGuideScripts = () =>
  api.get('/voices/guide-script')

export const getVoiceProviders = () =>
  api.get('/voices/providers')

export const saveVoiceProviderConfig = (provider, payload) =>
  api.put(`/voices/providers/${provider}`, payload)

export const clearVoiceProviderKey = (provider) =>
  api.delete(`/voices/providers/${provider}/key`)

export const testVoiceProvider = (provider, payload = {}) =>
  api.post(`/voices/providers/${provider}/test`, payload)

export const getVoiceProfiles = (params = {}) =>
  api.get('/voices', { params })

export const createVoiceProfile = (formData) =>
  api.post('/voices', formData, { headers: { 'Content-Type': 'multipart/form-data' } })

export const updateVoiceProfile = (voiceId, payloadOrForm) => {
  const isForm = payloadOrForm instanceof FormData
  return api.put(`/voices/${voiceId}`, payloadOrForm, isForm ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined)
}

export const deleteVoiceProfile = (voiceId) =>
  api.delete(`/voices/${voiceId}`)

export const previewVoiceProfile = (voiceId, text = '') =>
  api.post(`/voices/${voiceId}/preview`, text ? { text } : {})

export default api
