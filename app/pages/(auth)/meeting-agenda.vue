<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { z } from 'zod'
import { perPageLimit } from '~/const/utils'
import { fileUpload } from '~/services/files'

// Composables & Services
const { dropdownToOrganization, getDropdownToOrganization } = useApiDropdown()
const { reveal: confirm } = useConfirmService()
const toast = useToast()

/* =========================
  TAB & TABLE STATE
========================= */
const tabs = [
  {
    label: 'Agenda Berjalan',
    value: '',
    icon: 'i-lucide-calendar-play'
  },
  { label: 'Agenda Selesai', value: 'done', icon: 'i-lucide-calendar-check' }
]
const activeTab = ref('') // Default ke Agenda Berjalan

const selectedRT = ref()
const isOpen = ref(false)
const mode = ref<'add' | 'edit'>('add')
const editingId = ref<string | null>(null)
const loading = ref(false)
const summaryFileRaw = ref<File | null>(null)
const isOpenDetail = ref(false)
const selectedAgenda = ref<any>(null as any)
const loadingDetail = ref(false)

const openDetailModal = async (row: any) => {
  isOpenDetail.value = true
  loadingDetail.value = true
  try {
    const res = await useApi(`/agenda/${row.id}`, { silent: true })
    if (res.status === 1 && res.data) {
      selectedAgenda.value = res.data
      return
    }
  } catch {
    // fallback ke data tabel jika API gagal
  } finally {
    loadingDetail.value = false
  }
  selectedAgenda.value = row
}

const forsLabels = computed(() => {
  if (!selectedAgenda.value?.fors) return []
  const orgs = dropdownToOrganization.value || []
  return selectedAgenda.value.fors.map((id: string) => {
    const found = orgs.find((o: any) => o.key === id)
    return found?.label || id
  })
})

const columnsAgendaTable = [
  { accessorKey: 'title', header: 'Agenda' },
  { accessorKey: 'start_date', header: 'Waktu Pelaksanaan' },
  { accessorKey: 'location', header: 'Lokasi' },
  { accessorKey: 'action', header: 'Aksi' }
]

const dataAgendaCard = ref<any[]>([])
const pagination = ref({
  current_page: 1,
  last_page: 1,
  per_page: 10,
  total: 0
})

/* =========================
  FORM STATE & SCHEMA
========================= */
const AgendaFormSchema = z.object({
  title: z.string().min(1, 'Judul agenda wajib diisi'),
  fors: z.array(z.string()).default([]),
  description: z.string().min(1, 'Deskripsi wajib diisi'),
  location: z.string().optional().nullable(),
  start_date: z.any().refine((val) => !!val, 'Tanggal mulai wajib diisi'),
  start_time: z.any().refine((val) => !!val, 'Jam mulai wajib diisi'),
  end_date: z.any().optional().nullable(),
  end_time: z.any().optional().nullable(),
  summary_note: z.string().optional().nullable(),
  summary_file: z.string().optional().nullable()
})

type AgendaFormSchema = z.infer<typeof AgendaFormSchema>

const form = reactive({
  title: '',
  fors: [],
  description: '',
  location: '',
  start_date: null,
  start_time: null,
  end_date: null,
  end_time: null,
  summary_note: '',
  summary_file: ''
})

/* =========================
  METHODS
========================= */
const getData = async () => {
  loading.value = true
  try {
    const endpoint =
      activeTab.value === 'done' ? '/agenda?done=true' : '/agenda'

    const res = await useApi(endpoint, {
      params: {
        rt: selectedRT.value,
        page: pagination.value.current_page,
        limit: pagination.value.per_page
      },
      method: 'GET'
    })

    if (res.status === 1) {
      dataAgendaCard.value = res.data
      if (res.pagination) {
        if (res.pagination) { pagination.value = { ...res.pagination } }
      }
    }
  } catch (err) {
    console.error('Fetch error:', err)
  } finally {
    loading.value = false
  }
}

const isUrl = (str: string) => {
  if (!str) return false
  const pattern = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)*\/?$/
  return pattern.test(str)
}

const openAddModal = () => {
  resetForm()
  mode.value = 'add'
  isOpen.value = true
}

const openEditModal = async (row: any) => {
  resetForm()
  mode.value = 'edit'
  editingId.value = row.id

  Object.assign(form, {
    ...row,
    location: row.location || '',
    description: row.description || '',
    start_date: parseToCalendarDate(row.start_date),
    start_time: parseToTime(row.start_time),
    end_date: row.end_date ? parseToCalendarDate(row.end_date) : null,
    end_time: row.end_time ? parseToTime(row.end_time) : null,
    fors: Array.isArray(row.fors) ? row.fors.map((f: any) => f.id || f) : [],
    summary_note: row.summary_note || '',
    summary_file: row.summary_file || ''
  })
  isOpen.value = true
}

const confirmDelete = async (row: any) => {
  const ok = await confirm({
    title: 'Hapus Data Agenda?',
    description: `Apakah Anda yakin ingin menghapus "${row.title}"?`,
    confirmLabel: 'Hapus',
    cancelLabel: 'Batal',
    color: 'error'
  })

  if (!ok) return

  try {
    loading.value = true
    const res = await useApi(`/agenda/${row.id}`, { method: 'DELETE' })
    if (res.status === 1) {
      toast.add({ title: 'Data berhasil dihapus', color: 'success' })
      getData()
    }
  } catch (err: any) {
    toast.add({ title: err?.message || 'Gagal menghapus data', color: 'error' })
  } finally {
    loading.value = false
  }
}

const resetForm = () => {
  Object.assign(form, {
    title: '',
    fors: [],
    description: '',
    location: '',
    start_date: null,
    start_time: null,
    end_date: null,
    end_time: null,
    summary_note: '',
    summary_file: ''
  })
  summaryFileRaw.value = null
}

const saveData = async (event: FormSubmitEvent<AgendaFormSchema>) => {
  try {
    loading.value = true

    // Upload file summary jika ada file baru yang dipilih
    let finalSummaryFile = form.summary_file
    if (summaryFileRaw.value) {
      const uploadRes = await fileUpload(summaryFileRaw.value)
      if (!uploadRes) {
        toast.add({
          title:
            'Gagal mengunggah file laporan. Pastikan format dan ukuran file sesuai (maks. 25MB).',
          color: 'error'
        })
        return
      }
      finalSummaryFile = uploadRes
    }

    const payload = {
      ...event.data,
      location: event.data.location || '',
      start_date: formatDOB(event.data.start_date),
      start_time: formatTimeValue(event.data.start_time),
      end_date: event.data.end_date ? formatDOB(event.data.end_date) : null,
      end_time: event.data.end_time
        ? formatTimeValue(event.data.end_time)
        : null,
      fors: event.data.fors || [],
      // Masukkan ke payload
      summary_note: event.data.summary_note || '',
      summary_file: finalSummaryFile || null
    }

    const url = mode.value === 'add' ? '/agenda' : `/agenda/${editingId.value}`
    const method = mode.value === 'add' ? 'POST' : 'PUT'

    const res = await useApi(url, { method, body: payload })

    if (res.status === 1) {
      toast.add({ title: 'Berhasil menyimpan data', color: 'success' })
      summaryFileRaw.value = null
      isOpen.value = false
      getData()
    }
  } catch (err: any) {
    toast.add({ title: err?.message || 'Terjadi kesalahan', color: 'error' })
  } finally {
    loading.value = false
  }
}

/* =========================
  WATCHERS
========================= */
// Watcher untuk tab, RT, dan per_page (semuanya reset ke hal 1)
watch([activeTab, selectedRT, () => pagination.value.per_page], () => {
  pagination.value.current_page = 1
  getData()
})

onMounted(() => {
  getDropdownToOrganization()
  getData()
})

definePageMeta({
  middleware: ['auth']
})
</script>

<template>
  <div class="space-y-6">
    <ConfirmDialog />

    <SharedHeaderBg>
      <div class="flex items-center gap-3">
        <div class="p-2 bg-primary-50 rounded-lg">
          <UIcon
            name="i-lucide-calendar-days"
            class="w-5 h-5 text-primary-600"
          />
        </div>
        <h2 class="text-lg font-bold text-gray-900">Manajemen Agenda</h2>
      </div>

      <div class="flex items-center gap-3">
        <USelectMenu
          v-model="selectedRT"
          placeholder="Filter Organisasi"
          :items="dropdownToOrganization"
          value-key="key"
          label-key="label"
          class="w-44"
        />
        <UButton
          color="primary"
          icon="i-lucide-plus-circle"
          class="rounded-full px-6"
          @click="openAddModal"
        >
          Tambah Agenda
        </UButton>
      </div>
    </SharedHeaderBg>

    <div class="border-b border-gray-100">
      <UTabs
        v-model="activeTab"
        :items="tabs"
        class="w-full"
        :ui="{ root: 'flex items-center gap-4' }"
      />
    </div>

    <div
      class="bg-white border border-gray-100 rounded-3xl overflow-hidden shadow-sm"
    >
      <UTable
        :data="dataAgendaCard"
        :columns="columnsAgendaTable"
        :loading="loading"
      >
        <template #start_date-cell="{ row }">
          <div class="flex flex-col">
            <span class="font-bold text-gray-900">{{
              formatDate(row.original.start_date)
            }}</span>
            <span class="text-xs text-gray-500"
              >{{ row.original.start_time }} WIB</span
            >
          </div>
        </template>

        <template #location-cell="{ row }">
          <div class="max-w-64">
            <template v-if="isUrl(row.original.location)">
              <a
                :href="
                  row.original.location.startsWith('http')
                    ? row.original.location
                    : `https://${row.original.location}`
                "
                target="_blank"
                class="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-xs font-bold hover:bg-blue-100 transition-colors"
              >
                <UIcon name="i-lucide-video" class="w-3.5 h-3.5" />
                Buka Link Meeting
              </a>
            </template>
            <template v-else>
              <div class="flex items-center gap-2 text-gray-600 text-sm italic">
                <UIcon name="i-lucide-map-pin" class="w-3.5 h-3.5 opacity-50" />
                {{ row.original.location || '-' }}
              </div>
            </template>
          </div>
        </template>

        <template #action-cell="{ row }">
          <div class="flex gap-1">
            <UButton
              icon="i-lucide-eye"
              variant="ghost"
              color="info"
              @click="openDetailModal(row.original)"
            />

            <UButton
              icon="i-lucide-pencil"
              variant="ghost"
              color="neutral"
              @click="openEditModal(row.original)"
            />

            <UButton
              icon="i-lucide-trash-2"
              variant="ghost"
              color="error"
              @click="confirmDelete(row.original)"
            />
          </div>
        </template>
      </UTable>
    </div>

    <div class="flex justify-between items-center">
      <div class="flex items-center gap-2 text-sm text-gray-600">
        <span>Tampilkan</span>
        <USelect
          v-model.number="pagination.per_page"
          :items="perPageLimit"
          value-attribute="value"
          option-attribute="label"
          class="w-24"
        />
      </div>
      <UPagination
        v-model:page="pagination.current_page"
        :total="pagination.total"
        :items-per-page="pagination.per_page"
        :max="7"
        @update:page="getData"
      />
    </div>

    <UModal v-model:open="isOpenDetail" :ui="{ content: 'sm:max-w-lg' }">
      <template #header>
        <div class="flex flex-col gap-1">
          <span class="text-lg font-bold text-gray-900">{{
            selectedAgenda?.title
          }}</span>
          <span class="text-xs text-gray-500"
            >Dibuat oleh {{ selectedAgenda?.author?.name || '-' }}</span
          >
        </div>
      </template>

      <template #body>
        <div
          v-if="loadingDetail"
          class="flex items-center justify-center py-12"
        >
          <UIcon
            name="i-lucide-loader-2"
            class="w-6 h-6 animate-spin text-primary-600"
          />
        </div>

        <div v-else class="space-y-5">
          <!-- Waktu & Lokasi -->
          <div class="p-4 bg-gray-50 rounded-2xl space-y-2">
            <h4
              class="text-xs font-black text-gray-400 uppercase tracking-widest"
            >
              Waktu &amp; Lokasi
            </h4>
            <div class="space-y-1.5 text-sm">
              <div class="flex items-start gap-2">
                <UIcon
                  name="i-lucide-calendar"
                  class="w-4 h-4 text-primary-500 shrink-0 mt-0.5"
                />
                <div>
                  <span class="font-medium text-gray-800"
                    >{{ formatDate(selectedAgenda?.start_date) }}
                    {{ selectedAgenda?.start_time }}</span
                  >
                  <template v-if="selectedAgenda?.end_date">
                    <span class="text-gray-400 mx-1">s/d</span>
                    <span class="font-medium text-gray-800"
                      >{{ formatDate(selectedAgenda?.end_date) }}
                      {{ selectedAgenda?.end_time }}</span
                    >
                  </template>
                </div>
              </div>
              <div
                v-if="selectedAgenda?.location"
                class="flex items-start gap-2"
              >
                <UIcon
                  name="i-lucide-map-pin"
                  class="w-4 h-4 text-primary-500 shrink-0 mt-0.5"
                />
                <span class="text-gray-600">{{ selectedAgenda.location }}</span>
              </div>
            </div>
          </div>

          <!-- Deskripsi -->
          <div class="p-4 bg-gray-50 rounded-2xl">
            <h4
              class="text-xs font-black text-gray-400 uppercase mb-3 tracking-widest"
            >
              Deskripsi
            </h4>
            <p class="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
              {{ selectedAgenda?.description || '-' }}
            </p>
          </div>

          <!-- Ditujukan Untuk -->
          <div v-if="forsLabels.length" class="p-4 bg-gray-50 rounded-2xl">
            <h4
              class="text-xs font-black text-gray-400 uppercase mb-3 tracking-widest"
            >
              Ditujukan Untuk
            </h4>
            <div class="flex flex-wrap gap-2">
              <UBadge
                v-for="label in forsLabels"
                :key="label"
                color="neutral"
                variant="soft"
                size="sm"
              >
                {{ label }}
              </UBadge>
            </div>
          </div>

          <!-- Kehadiran -->
          <div
            v-if="selectedAgenda?.presences_present?.length"
            class="p-4 bg-gray-50 rounded-2xl"
          >
            <h4
              class="text-xs font-black text-gray-400 uppercase mb-3 tracking-widest"
            >
              Kehadiran ({{ selectedAgenda.presences_present.length }})
            </h4>
            <div class="space-y-2">
              <div
                v-for="presence in selectedAgenda.presences_present"
                :key="presence.id"
                class="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-gray-100"
              >
                <div class="p-1.5 bg-green-50 rounded-lg">
                  <UIcon
                    name="i-lucide-user-check"
                    class="w-4 h-4 text-green-600"
                  />
                </div>
                <div class="flex flex-col">
                  <span class="text-sm font-medium text-gray-900">{{
                    presence.participant?.name || '-'
                  }}</span>
                  <span class="text-[10px] text-gray-400 uppercase">{{
                    presence.participant?.username || ''
                  }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Laporan Hasil (Summary) — hanya jika ada -->
          <template
            v-if="selectedAgenda?.summary_note || selectedAgenda?.summary_file"
          >
            <div
              class="p-4 bg-primary-50/50 rounded-2xl border border-primary-100"
            >
              <h4
                class="text-xs font-black text-primary-700 uppercase mb-3 tracking-widest"
              >
                Laporan Hasil
              </h4>
              <p
                v-if="selectedAgenda?.summary_note"
                class="text-sm text-gray-700 leading-relaxed whitespace-pre-line italic mb-3"
              >
                "{{ selectedAgenda.summary_note }}"
              </p>

              <div
                v-if="selectedAgenda?.summary_file"
                class="overflow-hidden rounded-2xl border bg-white shadow-sm"
              >
                <template
                  v-if="
                    selectedAgenda.summary_file.match(
                      /\.(jpg|jpeg|png|webp)$/i
                    )
                  "
                >
                  <img
                    :src="selectedAgenda.summary_file"
                    class="w-full h-auto max-h-80 object-contain bg-gray-50"
                  />
                </template>

                <template
                  v-else-if="
                    selectedAgenda.summary_file.match(/\.pdf$/i)
                  "
                >
                  <div class="flex items-center justify-between p-4">
                    <div class="flex items-center gap-3">
                      <div class="p-2 bg-red-50 rounded-lg">
                        <UIcon
                          name="i-lucide-file-text"
                          class="w-6 h-6 text-red-600"
                        />
                      </div>
                      <div class="flex flex-col">
                        <span class="text-sm font-bold text-gray-800"
                          >Dokumen PDF</span
                        >
                        <span class="text-[10px] text-gray-400 uppercase"
                          >Klik untuk membaca</span
                        >
                      </div>
                    </div>
                    <UButton
                      :to="selectedAgenda.summary_file"
                      target="_blank"
                      color="neutral"
                      variant="subtle"
                      size="sm"
                      icon="i-lucide-external-link"
                      >Buka PDF</UButton
                    >
                  </div>
                </template>

                <template v-else>
                  <div class="flex items-center justify-between p-4">
                    <div class="flex items-center gap-3">
                      <div class="p-2 bg-blue-50 rounded-lg">
                        <UIcon
                          name="i-lucide-file-output"
                          class="w-6 h-6 text-blue-600"
                        />
                      </div>
                      <div class="flex flex-col">
                        <span class="text-sm font-bold text-gray-800"
                          >Lampiran Dokumen</span
                        >
                        <span class="text-[10px] text-gray-400 uppercase"
                          >Format:
                          {{
                            selectedAgenda.summary_file.split('.').pop()
                          }}</span
                        >
                      </div>
                    </div>
                    <UButton
                      :to="selectedAgenda.summary_file"
                      target="_blank"
                      color="primary"
                      variant="soft"
                      size="sm"
                      icon="i-lucide-download"
                      >Download</UButton
                    >
                  </div>
                </template>
              </div>
            </div>
          </template>
        </div>
      </template>
    </UModal>

    <UModal v-model:open="isOpen" :ui="{ body: 'sm:max-w-xl' }">
      <template #header>
        <div class="flex flex-col">
          <span class="text-lg font-bold"
            >{{ mode === 'add' ? 'Buat' : 'Perbarui' }} Agenda</span
          >
          <span
            class="text-xs text-gray-500 font-medium uppercase tracking-wider"
            >Lengkapi rincian kegiatan warga</span
          >
        </div>
      </template>

      <template #body>
        <UForm
          :schema="AgendaFormSchema"
          :state="form"
          class="space-y-6 py-2"
          @submit="saveData"
        >
          <!-- Section Detail Utama: Di-disable jika Tab Selesai -->
          <fieldset
            :disabled="mode === 'edit' && activeTab === 'done'"
            class="space-y-6 group"
          >
            <div
              v-if="mode === 'edit' && activeTab === 'done'"
              class="flex items-center gap-2 text-[10px] text-amber-600 font-bold bg-amber-50 p-2 rounded-lg mb-2"
            >
              <UIcon name="i-lucide-lock" class="w-3 h-3" />
              DETAIL UTAMA DIKUNCI KARENA AGENDA TELAH SELESAI
            </div>

            <UFormField name="title" label="Judul Agenda" required>
              <UInput
                v-model="form.title"
                placeholder="Contoh: Kerja Bakti Bulanan"
                size="lg"
              />
            </UFormField>

            <UFormField
              name="fors"
              label="Ditujukan Untuk"
              help="Pilih tujuan atau biarkan kosong untuk seluruh warga"
            >
              <USelect
                v-model="form.fors"
                :items="dropdownToOrganization"
                multiple
                value-key="key"
                label-key="label"
                placeholder="Pilih Ditujukan untuk"
                size="lg"
              />
            </UFormField>

            <div
              class="grid grid-cols-2 gap-x-4 gap-y-6 p-4 bg-gray-50 rounded-2xl border border-gray-100"
            >
              <UFormField name="start_date" label="Tanggal Mulai" required>
                <UInputDate v-model="form.start_date" />
              </UFormField>
              <UFormField name="start_time" label="Jam Mulai" required>
                <UInputTime v-model="form.start_time" :hour-cycle="24" />
              </UFormField>
              <UFormField name="end_date" label="Tanggal Selesai (Opsional)">
                <UInputDate v-model="form.end_date" />
              </UFormField>
              <UFormField name="end_time" label="Jam Selesai (Opsional)">
                <UInputTime v-model="form.end_time" :hour-cycle="24" />
              </UFormField>
            </div>

            <UFormField name="location" label="Lokasi / Tautan">
              <UInput
                v-model="form.location"
                placeholder="Alamat fisik atau Link Zoom/Meet"
                size="lg"
              >
                <template #leading>
                  <UIcon
                    :name="
                      isUrl(form.location)
                        ? 'i-lucide-link'
                        : 'i-lucide-map-pin'
                    "
                  />
                </template>
              </UInput>
            </UFormField>

            <UFormField name="description" label="Detail Kegiatan" required>
              <UTextarea
                v-model="form.description"
                :rows="4"
                placeholder="Tuliskan detail agenda di sini..."
              />
            </UFormField>
          </fieldset>

          <template v-if="mode === 'edit' && activeTab === 'done'">
            <div
              class="p-4 bg-primary-50/50 rounded-2xl border border-primary-100 space-y-4"
            >
              <div
                class="flex items-center gap-2 text-primary-700 font-bold text-sm"
              >
                <UIcon name="i-lucide-clipboard-check" />
                Laporan Hasil Kegiatan (Summary)
              </div>

              <UFormField name="summary_note" label="Catatan Hasil Kegiatan">
                <UTextarea
                  v-model="form.summary_note"
                  placeholder="Tuliskan rangkuman atau catatan hasil agenda yang telah terlaksana..."
                  :rows="3"
                />
              </UFormField>

              <UFormField
                name="summary_file"
                label="Dokumentasi / File Laporan"
              >
                <div class="space-y-2">
                  <!-- Preview jika sudah ada file -->
                  <div
                    v-if="form.summary_file"
                    class="flex items-center gap-2 p-2 bg-white rounded-lg border text-xs"
                  >
                    <UIcon name="i-lucide-file-text" class="text-primary-500" />
                    <span class="truncate flex-1">{{
                      form.summary_file.split('/').pop()
                    }}</span>
                    <UButton
                      color="error"
                      variant="ghost"
                      icon="i-lucide-x"
                      size="xs"
                      @click="form.summary_file = ''"
                    />
                  </div>

                  <UFileUpload
                    v-model="summaryFileRaw"
                    accept=".jpg,.jpeg,.png,.pdf,.doc,.docx"
                    icon="i-lucide-upload"
                    label="Klik untuk unggah file laporan"
                  />
                  <p class="text-[10px] text-gray-400">
                    Dukungan format: Gambar, PDF, atau Dokumen.
                  </p>
                </div>
              </UFormField>
            </div>
          </template>

          <div class="flex justify-end gap-3 pt-4">
            <UButton variant="ghost" color="neutral" @click="isOpen = false"
              >Batal</UButton
            >
            <UButton
              type="submit"
              color="primary"
              :loading="loading"
              class="px-8 rounded-full"
            >
              Simpan Agenda
            </UButton>
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
