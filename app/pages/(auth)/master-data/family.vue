<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { watchWithFilter, debounceFilter } from '@vueuse/core'
import { perPageLimit } from '~/const/utils'
import { genderItems, religionOptions, nationalityOptions, maritalStatusOptions, educationOptions } from '~/const/dropdown'

definePageMeta({ middleware: ['auth'] })

const {
  dropdownRT,
  dropdownAddress,
  dropdownResidenceCategory,
  getDropdownRT,
  getDropdownAddress,
  getDropdownResidenceCategory
} = useApiDropdown()

// =========================
// ZOD HELPERS
// =========================

const requiredText = (message: string) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : value),
    z.string().min(1, message)
  )

const optionalText = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z.string().nullable()
)

// =========================
// SCHEMA
// =========================

const residentSchema = z.object({
  name: requiredText('Nama wajib diisi'),
  phone: optionalText,
  gender: requiredText('Gender wajib diisi'),
  dob: requiredText('Tanggal lahir wajib diisi'),
  pob: requiredText('Tempat lahir wajib diisi'),
  nik: optionalText,
  religion: requiredText('Agama wajib diisi'),
  avatar: optionalText,
  blood_type: optionalText,
  email: optionalText,
  job: optionalText,
  nationality: optionalText,
  marital_status: optionalText,
  last_education: optionalText
})

const headSchema = z.object({
  name: requiredText('Nama wajib diisi'),
  phone: requiredText('No HP wajib diisi'),
  gender: requiredText('Gender wajib diisi'),
  dob: requiredText('Tanggal lahir wajib diisi'),
  pob: requiredText('Tempat lahir wajib diisi'),
  nik: optionalText,
  religion: requiredText('Agama wajib diisi'),
  avatar: optionalText,
  blood_type: optionalText,
  email: optionalText,
  job: optionalText,
  nationality: optionalText,
  marital_status: optionalText,
  last_education: optionalText
})

const stepAddressSchema = z.object({
  rt: z.string().min(1, 'RT wajib dipilih'),
  address: z.string().min(1, 'Alamat wajib dipilih'),
  category: z.string().min(1, 'Kategori wajib dipilih')
})

const stepHeadSchema = z.object({
  head: headSchema
})

const stepSpouseSchema = z.object({
  spouse: residentSchema.nullable()
})

const stepFamilySchema = z.object({
  childs: z.array(residentSchema),
  others: z.array(residentSchema)
})

const FamilyCardFormSchema = z.object({
  rt: z.string().min(1, 'RT wajib dipilih'),
  address: z.string().min(1, 'Alamat wajib dipilih'),
  category: z.string().min(1, 'Kategori wajib dipilih'),

  head: headSchema,
  spouse: residentSchema.nullable(),
  childs: z.array(residentSchema),
  others: z.array(residentSchema)
})

type FamilyCardFormSchema = z.infer<typeof FamilyCardFormSchema>

type ResidentForm = z.infer<typeof residentSchema>
type HeadForm = z.infer<typeof headSchema>

// =========================
// STATE
// =========================

const { reveal: confirm } = useConfirmService()
const toast = useToast()

const isOpen = ref(false)
const mode = ref<'add' | 'edit'>('add')
const editingId = ref<string | null>(null)

const loading = ref(false)
const loadingEdit = ref(false)
const loadingToggle = ref(false)
const loadingRegister = ref(false)

const isRegisterModalOpen = ref(false)
const registerTarget = ref<any>(null)
const registerModalMode = ref<'register' | 'resend'>('register')

const search = ref('')
const selectedRT = ref()
const selectedWelcomeWa = ref<string | undefined>(undefined)
const currentStep = ref(0)

const welcomeWaFilterOptions = [
  { key: 'not_sent', label: 'Terdaftar - WA Belum Terkirim' },
  { key: 'sent', label: 'WA Terkirim' }
]

const dataFamilyCard = ref<any[]>([])
const completedSteps = ref<number[]>([])

const pagination = ref({
  current_page: 1,
  last_page: 1,
  per_page: 10,
  total: 0
})

const createResident = (): ResidentForm => ({
  name: '',
  phone: null,
  gender: '',
  dob: '',
  pob: '',
  nik: null,
  religion: '',
  avatar: null,
  blood_type: null,
  email: null,
  job: null,
  nationality: null,
  marital_status: null,
  last_education: null
})

const createHead = (): HeadForm => ({
  name: '',
  phone: '',
  gender: '',
  dob: '',
  pob: '',
  nik: null,
  religion: '',
  avatar: null,
  blood_type: null,
  email: null,
  job: null,
  nationality: null,
  marital_status: null,
  last_education: null
})

const form = reactive<FamilyCardFormSchema>({
  rt: '',
  address: '',
  category: '',

  head: createHead(),
  spouse: null,
  childs: [],
  others: []
})

// =========================
// TABLE
// =========================

const columnsFamilyTable = [
  { accessorKey: 'head', header: 'Kepala Keluarga' },
  { accessorKey: 'total', header: 'Total Anggota' },
  { id: 'is_registered', header: 'Registrasi' },
  { id: 'welcome_wa', header: 'Welcome WA' },
  { id: 'status', header: 'Status' },
  { accessorKey: 'spouse', header: 'Pasangan' },
  { id: 'action', header: 'Aksi' }
]

// =========================
// STEPPER
// =========================

const stepItems = computed(() => [
  {
    title: 'Alamat',
    icon: completedSteps.value.includes(0)
      ? 'i-lucide-circle-check-big'
      : 'i-lucide-map-pinned'
  },
  {
    title: 'Kepala Keluarga',
    icon: completedSteps.value.includes(1)
      ? 'i-lucide-circle-check-big'
      : 'i-lucide-user-round'
  },
  {
    title: 'Pasangan',
    icon: completedSteps.value.includes(2)
      ? 'i-lucide-circle-check-big'
      : 'i-lucide-heart-handshake'
  },
  {
    title: 'Anak & Lainnya',
    icon: completedSteps.value.includes(3)
      ? 'i-lucide-circle-check-big'
      : 'i-lucide-users'
  },
  {
    title: 'Review',
    icon: 'i-lucide-clipboard-list'
  }
])

// =========================
// HELPERS
// =========================

const resetForm = () => {
  Object.assign(form, {
    rt: '',
    address: '',
    category: '',
    head: createHead(),
    spouse: null,
    childs: [],
    others: []
  })

  currentStep.value = 0
  editingId.value = null
  completedSteps.value = []
}

const addChild = () => {
  form.childs.push(createResident())
}

const removeChild = (index: number) => {
  form.childs.splice(index, 1)
}

const addOthers = () => {
  form.others.push(createResident())
}

const removeOthers = (index: number) => {
  form.others.splice(index, 1)
}

const enableSpouse = () => {
  form.spouse = createResident()
}

const removeSpouse = () => {
  form.spouse = null
}

const addressHandler = () => {
  form.address = ''
  getDropdownAddress(form.rt)
}

const pushCompletedStep = (stepIndex: number) => {
  if (!completedSteps.value.includes(stepIndex)) {
    completedSteps.value.push(stepIndex)
  }
}

const showValidationError = (message: string) => {
  toast.add({
    title: message || 'Lengkapi data terlebih dahulu',
    color: 'error'
  })
}

const validateStep = (stepIndex: number) => {
  let result: z.SafeParseReturnType<any, any> | undefined

  if (stepIndex === 0) {
    result = stepAddressSchema.safeParse({
      rt: form.rt,
      address: form.address,
      category: form.category
    })
  }

  if (stepIndex === 1) {
    result = stepHeadSchema.safeParse({
      head: form.head
    })
  }

  if (stepIndex === 2) {
    result = stepSpouseSchema.safeParse({
      spouse: form.spouse
    })
  }

  if (stepIndex === 3) {
    result = stepFamilySchema.safeParse({
      childs: form.childs,
      others: form.others
    })
  }

  if (!result) return true

  if (!result.success) {
    showValidationError(result.error.issues[0]?.message || 'Data belum lengkap')
    return false
  }

  return true
}

const hydrateCompletedSteps = () => {
  const nextCompleted: number[] = []

  if (
    stepAddressSchema.safeParse({
      rt: form.rt,
      address: form.address,
      category: form.category
    }).success
  ) {
    nextCompleted.push(0)
  }

  if (stepHeadSchema.safeParse({ head: form.head }).success) {
    nextCompleted.push(1)
  }

  if (stepSpouseSchema.safeParse({ spouse: form.spouse }).success) {
    nextCompleted.push(2)
  }

  if (
    stepFamilySchema.safeParse({
      childs: form.childs,
      others: form.others
    }).success
  ) {
    nextCompleted.push(3)
  }

  completedSteps.value = nextCompleted
}

const nextStep = () => {
  const valid = validateStep(currentStep.value)
  if (!valid) return

  pushCompletedStep(currentStep.value)

  if (currentStep.value < 4) {
    currentStep.value += 1
  }
}

const prevStep = () => {
  if (currentStep.value > 0) {
    currentStep.value -= 1
  }
}

const validateFinalForm = () => {
  const result = FamilyCardFormSchema.safeParse(form)

  if (!result.success) {
    showValidationError(result.error.issues[0]?.message || 'Data belum lengkap')
    return false
  }

  return true
}

// =========================
// API
// =========================

const getData = async () => {
  loading.value = true

  try {
    const res = await useApi('/familly/get', {
      params: {
        search: search.value,
        rt: selectedRT.value,
        welcome_wa: selectedWelcomeWa.value,
        page: pagination.value.current_page,
        limit: pagination.value.per_page
      }
    })

    if (res.status === 1) {
      dataFamilyCard.value = res.data
      if (res.pagination) { pagination.value = { ...res.pagination } }
    }
  } finally {
    loading.value = false
  }
}

const openAddModal = async () => {
  resetForm()

  await Promise.all([getDropdownRT(), getDropdownResidenceCategory()])

  mode.value = 'add'
  isOpen.value = true
}

const openEditModal = async (row: any) => {
  loadingEdit.value = true

  try {
    resetForm()
    mode.value = 'edit'
    editingId.value = row.id

    await Promise.all([getDropdownRT(), getDropdownResidenceCategory()])

    const res = await useApi(`/familly/show/${row.id}`)

    if (res.status === 1) {
      const d = res.data

      form.rt = d.rt || ''
      await getDropdownAddress(d.rt)

      form.address = d.address || ''
      form.category = d.head?.category || ''

      form.head = {
        ...createHead(),
        ...d.head,
        name: d.head?.name ?? '',
        phone: d.head?.phone ?? '',
        gender: d.head?.gender ?? '',
        dob: d.head?.dob ?? '',
        pob: d.head?.pob ?? '',
        nik: d.head?.nik ?? null,
        religion: d.head?.religion ?? '',
        avatar: d.head?.avatar ?? null,
        blood_type: d.head?.blood_type ?? null,
        email: d.head?.email ?? null,
        job: d.head?.job ?? null,
        nationality: d.head?.nationality ?? null,
        marital_status: d.head?.marital_status ?? null,
        last_education: d.head?.last_education ?? null
      }

      form.spouse = d.spouse
        ? {
            ...createResident(),
            ...d.spouse,
            name: d.spouse?.name ?? '',
            phone: d.spouse?.phone ?? null,
            gender: d.spouse?.gender ?? '',
            dob: d.spouse?.dob ?? '',
            pob: d.spouse?.pob ?? '',
            nik: d.spouse?.nik ?? null,
            religion: d.spouse?.religion ?? '',
            avatar: d.spouse?.avatar ?? null,
            blood_type: d.spouse?.blood_type ?? null,
            email: d.spouse?.email ?? null,
            job: d.spouse?.job ?? null,
            nationality: d.spouse?.nationality ?? null,
            marital_status: d.spouse?.marital_status ?? null,
            last_education: d.spouse?.last_education ?? null
          }
        : null

      form.childs =
        d.childs?.map((c: any) => ({
          ...createResident(),
          ...c,
          name: c?.name ?? '',
          phone: c?.phone ?? null,
          gender: c?.gender ?? '',
          dob: c?.dob ?? '',
          pob: c?.pob ?? '',
          nik: c?.nik ?? null,
          religion: c?.religion ?? '',
          avatar: c?.avatar ?? null,
          blood_type: c?.blood_type ?? null,
          email: c?.email ?? null,
          job: c?.job ?? null,
          nationality: c?.nationality ?? null,
          marital_status: c?.marital_status ?? null,
          last_education: c?.last_education ?? null
        })) || []

      form.others =
        d.others?.map((o: any) => ({
          ...createResident(),
          ...o,
          name: o?.name ?? '',
          phone: o?.phone ?? null,
          gender: o?.gender ?? '',
          dob: o?.dob ?? '',
          pob: o?.pob ?? '',
          nik: o?.nik ?? null,
          religion: o?.religion ?? '',
          avatar: o?.avatar ?? null,
          blood_type: o?.blood_type ?? null,
          email: o?.email ?? null,
          job: o?.job ?? null,
          nationality: o?.nationality ?? null,
          marital_status: o?.marital_status ?? null,
          last_education: o?.last_education ?? null
        })) || []

      hydrateCompletedSteps()
    }

    isOpen.value = true
  } finally {
    loadingEdit.value = false
  }
}

const saveData = async (event: FormSubmitEvent<FamilyCardFormSchema>) => {
  try {
    loading.value = true

    if (!validateFinalForm()) return

    if (mode.value === 'add') {
      const payload = {
        address: event.data.address,
        category: event.data.category,
        head: event.data.head,
        spouse: event.data.spouse,
        childs: event.data.childs,
        others: event.data.others
      }

      const res = await useApi('/familly/registration', {
        method: 'POST',
        body: payload
      })

      if (res.status === 1) {
        toast.add({
          title: 'Registrasi keluarga berhasil',
          color: 'success'
        })

        isOpen.value = false
        getData()
      }
    } else {
      const payload = {
        useraname_head: form.head?.username || null,
        head: form.head,
        spouse: form.spouse,
        childs: form.childs,
        others: form.others,
        total:
          1 + (form.spouse ? 1 : 0) + form.childs.length + form.others.length,
        rt: form.rt,
        address: form.address
      }

      const res = await useApi(`/familly/${editingId.value}`, {
        method: 'PUT',
        body: payload
      })

      if (res.status === 1) {
        toast.add({
          title: 'Data keluarga berhasil diupdate',
          color: 'success'
        })

        isOpen.value = false
        getData()
      }
    }
  } catch (err: any) {
    toast.add({
      title: err?.message || 'Terjadi kesalahan',
      color: 'error'
    })
  } finally {
    loading.value = false
  }
}

const confirmDelete = async (id: string) => {
  const ok = await confirm({
    title: 'Hapus Data Keluarga?',
    description: 'Data yang dihapus tidak dapat dikembalikan.',
    confirmLabel: 'Hapus',
    cancelLabel: 'Batal',
    color: 'error'
  })

  if (!ok) return

  try {
    loading.value = true

    const res = await useApi(`/familly/${id}`, {
      method: 'DELETE'
    })

    if (res.status === 1) {
      toast.add({
        title: 'Berhasil menghapus keluarga',
        color: 'success'
      })

      getData()
    }
  } finally {
    loading.value = false
  }
}

const toggleFamily = async (row: any) => {
  const isActive = row.is_active
  const label = isActive ? 'Nonaktifkan' : 'Aktifkan'
  const desc = isActive ? 'dinonaktifkan' : 'diaktifkan'

  const ok = await confirm({
    title: `${label} Keluarga?`,
    description: `Keluarga dengan kepala ${row.head} akan ${desc}.`,
    confirmLabel: `Ya, ${label}`,
    cancelLabel: 'Batal',
    color: isActive ? 'error' : 'primary'
  })
  if (!ok) return

  loadingToggle.value = true
  try {
    const res = await useApi(`/familly/toggle/${row.id}`, {
      method: 'PATCH'
    })
    if (res.status === 1) {
      toast.add({
        title: `Keluarga berhasil di${desc}`,
        color: 'success'
      })
      getData()
    }
  } catch (err: any) {
    toast.add({
      title: err?.data?.message || err?.message || `Gagal ${desc.toLowerCase()} keluarga`,
      color: 'error'
    })
  } finally {
    loadingToggle.value = false
  }
}

const registerWaCheck = computed(() => validateWaNumber(registerTarget.value?.head_phone))

const openRegisterModal = (row: any, actionMode: 'register' | 'resend' = 'register') => {
  registerTarget.value = row
  registerModalMode.value = actionMode
  isRegisterModalOpen.value = true
}

const handleRegisterFamily = async () => {
  if (!registerTarget.value || !registerWaCheck.value.valid) return

  const isResend = registerModalMode.value === 'resend'
  const endpoint = isResend
    ? `/familly/${registerTarget.value.id}/resend-welcome-wa`
    : `/familly/${registerTarget.value.id}/register`

  loadingRegister.value = true
  try {
    const res = await useApi(endpoint, {
      method: 'POST'
    })

    if (res.status === 1) {
      toast.add({
        title: isResend
          ? 'Pesan welcome WhatsApp berhasil dikirim ulang'
          : 'Registrasi keluarga berhasil dan pesan WA telah dikirim',
        color: 'success'
      })
      isRegisterModalOpen.value = false
      getData()
    }
  } catch (err: any) {
    toast.add({
      title: err?.data?.message || err?.message || (isResend ? 'Gagal mengirim ulang pesan WA' : 'Gagal mendaftarkan keluarga'),
      color: 'error'
    })
  } finally {
    loadingRegister.value = false
  }
}

// =========================
// WATCH
// =========================

watchWithFilter(
  search,
  () => {
    pagination.value.current_page = 1
    getData()
  },
  { eventFilter: debounceFilter(400) }
)

watch(
  () => pagination.value.per_page,
  () => {
    pagination.value.current_page = 1
    getData()
  }
)

onMounted(() => {
  getDropdownRT()
  getData()
})
</script>

<template>
  <div class="space-y-4">
    <ConfirmDialog />

    <SharedHeaderBg>
      <div class="flex items-center gap-3">
        <div class="p-2 bg-primary-50 rounded-lg">
          <UIcon name="i-lucide-users-round" class="w-5 h-5 text-primary-600" />
        </div>
        <h2 class="text-lg font-bold text-gray-900">Manajemen Data Keluarga</h2>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari nama kepala keluarga..."
          class="w-64"
        />
        <USelectMenu
          v-model="selectedRT"
          placeholder="Filter RT"
          :items="dropdownRT"
          value-key="key"
          label-key="label"
          class="w-48"
          clear
          @change="pagination.current_page = 1; getData()"
        />
        <USelectMenu
          v-model="selectedWelcomeWa"
          placeholder="Filter Welcome WA"
          :items="welcomeWaFilterOptions"
          value-key="key"
          label-key="label"
          class="w-56"
          clear
          @change="pagination.current_page = 1; getData()"
        />
        <UButton
          color="neutral"
          icon="i-lucide-plus-circle"
          @click="openAddModal"
        >
          Tambah Keluarga
        </UButton>
      </div>
    </SharedHeaderBg>

    <div
      class="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm"
    >
      <UTable
        :data="dataFamilyCard"
        :columns="columnsFamilyTable"
        :loading="loading"
      >
        <template #is_registered-cell="{ row }">
          <UBadge
            :color="row.original.is_registered ? 'success' : 'neutral'"
            :variant="row.original.is_registered ? 'soft' : 'subtle'"
            size="sm"
            class="font-bold"
          >
            {{ row.original.is_registered ? 'Terdaftar' : 'Belum' }}
          </UBadge>
        </template>
        <template #welcome_wa-cell="{ row }">
          <UBadge
            v-if="!row.original.is_registered"
            color="neutral"
            variant="subtle"
            size="sm"
          >
            -
          </UBadge>
          <UBadge
            v-else-if="row.original.welcome_wa_sent"
            color="success"
            variant="soft"
            size="sm"
            class="font-semibold"
          >
            <UIcon name="i-lucide-check-circle-2" class="w-3.5 h-3.5 mr-1" />
            Terkirim
          </UBadge>
          <UBadge
            v-else-if="row.original.welcome_wa_status === 'failed'"
            color="error"
            variant="subtle"
            size="sm"
            class="font-semibold"
          >
            <UIcon name="i-lucide-x-circle" class="w-3.5 h-3.5 mr-1" />
            Gagal Kirim
          </UBadge>
          <UBadge
            v-else
            color="warning"
            variant="subtle"
            size="sm"
            class="font-semibold"
          >
            <UIcon name="i-lucide-clock" class="w-3.5 h-3.5 mr-1" />
            Belum Terkirim
          </UBadge>
        </template>
        <template #status-cell="{ row }">
          <UBadge
            :color="row.original.is_active ? 'success' : 'error'"
            variant="subtle"
            size="sm"
            class="cursor-pointer hover:ring-2 hover:ring-offset-1 transition-all duration-200"
            :class="[
              row.original.is_active ? 'hover:ring-success-300' : 'hover:ring-error-300',
              loadingToggle ? 'opacity-50 pointer-events-none' : ''
            ]"
            @click="toggleFamily(row.original)"
          >
            <UIcon
              :name="row.original.is_active ? 'i-lucide-check-circle' : 'i-lucide-x-circle'"
              class="w-3.5 h-3.5 mr-1"
            />
            {{ row.original.is_active ? 'Aktif' : 'Nonaktif' }}
          </UBadge>
        </template>
        <template #action-cell="{ row }">
          <div class="flex gap-1">
            <UTooltip v-if="!row.original.is_registered" text="Register & Kirim WA">
              <UButton
                icon="i-lucide-user-check"
                variant="ghost"
                color="success"
                size="sm"
                @click="openRegisterModal(row.original, 'register')"
              />
            </UTooltip>
            <UTooltip v-else text="Kirim Ulang Welcome WA">
              <UButton
                icon="i-lucide-send"
                variant="ghost"
                :color="row.original.welcome_wa_sent ? 'neutral' : 'warning'"
                size="sm"
                @click="openRegisterModal(row.original, 'resend')"
              />
            </UTooltip>
            <UTooltip text="Edit Data">
              <UButton
                icon="i-lucide-pencil"
                variant="ghost"
                color="neutral"
                size="sm"
                @click="openEditModal(row.original)"
              />
            </UTooltip>
            <UTooltip text="Hapus Data">
              <UButton
                icon="i-lucide-trash-2"
                variant="ghost"
                color="error"
                size="sm"
                @click="confirmDelete(row.original.id)"
              />
            </UTooltip>
          </div>
        </template>
      </UTable>
    </div>

    <div class="flex justify-between">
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
        @update:page="getData"
      />
    </div>

    <UModal v-model:open="isOpen" :ui="{ content: 'min-w-4xl' }">
      <template #header>
        <div class="flex flex-col gap-4 w-full">
          <h2 class="font-bold text-lg">
            {{ mode === 'add' ? 'Registrasi Keluarga' : 'Edit Keluarga' }}
          </h2>

          <UStepper v-model="currentStep" :items="stepItems" />
        </div>
      </template>

      <template #body>
        <UForm
          :schema="FamilyCardFormSchema"
          :state="form"
          class="space-y-6"
          @submit="saveData"
        >
          <!-- STEP 1 -->
          <div v-if="currentStep === 0" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <UFormField name="rt" label="RT" required>
                <USelect
                  v-model="form.rt"
                  :items="dropdownRT"
                  value-key="key"
                  label-key="label"
                  @change="addressHandler"
                />
              </UFormField>

              <UFormField name="category" label="Kategori Tinggal" required>
                <USelect
                  v-model="form.category"
                  :items="dropdownResidenceCategory"
                  value-key="key"
                  label-key="label"
                />
              </UFormField>
            </div>

            <UFormField name="address" label="Alamat / Kavling" required>
              <USelect
                v-model="form.address"
                :items="dropdownAddress"
                :disabled="!form.rt"
                value-key="key"
                label-key="label"
              />
            </UFormField>

            <div class="flex justify-end">
              <UButton type="button" @click="nextStep"> Lanjut </UButton>
            </div>
          </div>

          <!-- STEP 2 -->
          <div v-if="currentStep === 1" class="grid grid-cols-2 gap-4">
            <UFormField name="head.name" label="Nama" required>
              <UInput v-model="form.head.name" />
            </UFormField>

            <UFormField name="head.phone" label="No HP" required>
              <UInput v-model="form.head.phone" />
            </UFormField>

            <UFormField name="head.gender" label="Jenis Kelamin" required>
              <USelectMenu
                v-model="form.head.gender"
                :items="genderItems"
                value-key="key"
                label-key="label"
                size="xl"
                :ui="{ base: 'rounded-2xl' }"
              />
            </UFormField>

            <UFormField name="head.dob" label="Tanggal Lahir" required>
              <UInput v-model="form.head.dob" type="date" />
            </UFormField>

            <UFormField name="head.pob" label="Tempat Lahir" required>
              <UInput v-model="form.head.pob" />
            </UFormField>

            <UFormField name="head.religion" label="Agama" required>
              <USelectMenu
                v-model="form.head.religion"
                :items="religionOptions"
                value-key="key"
                label-key="label"
                size="xl"
                class="w-full"
              />
            </UFormField>

            <UFormField name="head.nik" label="NIK">
              <UInput v-model="form.head.nik" />
            </UFormField>

            <UFormField name="head.job" label="Pekerjaan">
              <UInput v-model="form.head.job" />
            </UFormField>

            <UFormField name="head.nationality" label="Kewarganegaraan">
              <USelectMenu
                v-model="form.head.nationality"
                :items="nationalityOptions"
                value-key="key"
                label-key="label"
                size="xl"
                class="w-full"
              />
            </UFormField>

            <UFormField name="head.marital_status" label="Status Pernikahan">
              <USelectMenu
                v-model="form.head.marital_status"
                :items="maritalStatusOptions"
                value-key="key"
                label-key="label"
                size="xl"
                class="w-full"
              />
            </UFormField>

            <UFormField name="head.last_education" label="Pendidikan Terakhir">
              <USelectMenu
                v-model="form.head.last_education"
                :items="educationOptions"
                value-key="key"
                label-key="label"
                size="xl"
                class="w-full"
              />
            </UFormField>

            <div class="col-span-2 flex justify-between">
              <UButton type="button" variant="soft" @click="prevStep">
                Kembali
              </UButton>
              <UButton type="button" @click="nextStep"> Lanjut </UButton>
            </div>
          </div>

          <!-- STEP 3 -->
          <div v-if="currentStep === 2" class="space-y-4">
            <div class="flex justify-between items-center">
              <h3 class="font-semibold">Data Pasangan</h3>

              <UButton v-if="!form.spouse" type="button" @click="enableSpouse">
                Tambah Pasangan
              </UButton>

              <UButton
                v-else
                type="button"
                color="error"
                variant="soft"
                @click="removeSpouse"
              >
                Hapus Pasangan
              </UButton>
            </div>

            <div v-if="form.spouse" class="grid grid-cols-2 gap-4">
              <UFormField name="spouse.name" label="Nama" required>
                <UInput v-model="form.spouse.name" />
              </UFormField>

              <UFormField name="spouse.phone" label="No HP">
                <UInput v-model="form.spouse.phone" />
              </UFormField>

              <UFormField name="spouse.gender" label="Jenis Kelamin" required>
                <USelectMenu
                  v-model="form.spouse.gender"
                  :items="genderItems"
                  value-key="key"
                  label-key="label"
                  size="xl"
                  :ui="{ base: 'rounded-2xl' }"
                />
              </UFormField>

              <UFormField name="spouse.dob" label="Tanggal Lahir" required>
                <UInput v-model="form.spouse.dob" type="date" />
              </UFormField>

              <UFormField name="spouse.pob" label="Tempat Lahir" required>
                <UInput v-model="form.spouse.pob" />
              </UFormField>

              <UFormField name="spouse.religion" label="Agama" required>
                <USelectMenu
                  v-model="form.spouse.religion"
                  :items="religionOptions"
                  value-key="key"
                  label-key="label"
                  size="xl"
                  class="w-full"
                />
              </UFormField>

              <UFormField name="spouse.nik" label="NIK">
                <UInput v-model="form.spouse.nik" />
              </UFormField>

              <UFormField name="spouse.job" label="Pekerjaan">
                <UInput v-model="form.spouse.job" />
              </UFormField>

              <UFormField name="spouse.nationality" label="Kewarganegaraan">
                <USelectMenu
                  v-model="form.spouse.nationality"
                  :items="nationalityOptions"
                  value-key="key"
                  label-key="label"
                  size="xl"
                  class="w-full"
                />
              </UFormField>

              <UFormField name="spouse.marital_status" label="Status Pernikahan">
                <USelectMenu
                  v-model="form.spouse.marital_status"
                  :items="maritalStatusOptions"
                  value-key="key"
                  label-key="label"
                  size="xl"
                  class="w-full"
                />
              </UFormField>

              <UFormField name="spouse.last_education" label="Pendidikan Terakhir">
                <USelectMenu
                  v-model="form.spouse.last_education"
                  :items="educationOptions"
                  value-key="key"
                  label-key="label"
                  size="xl"
                  class="w-full"
                />
              </UFormField>
            </div>

            <div class="flex justify-between pt-4">
              <UButton type="button" variant="soft" @click="prevStep">
                Kembali
              </UButton>
              <UButton type="button" @click="nextStep"> Lanjut </UButton>
            </div>
          </div>

          <!-- STEP 4 -->
          <div v-if="currentStep === 3" class="space-y-8">
            <div class="space-y-4">
              <div class="flex justify-between items-center">
                <h3 class="font-semibold">Daftar Anak</h3>
                <UButton type="button" @click="addChild">Tambah Anak</UButton>
              </div>

              <div
                v-for="(child, index) in form.childs"
                :key="index"
                class="border rounded-xl p-4 space-y-4"
              >
                <div class="flex justify-between">
                  <h4 class="font-medium">Anak {{ index + 1 }}</h4>
                  <UButton
                    type="button"
                    color="error"
                    variant="ghost"
                    @click="removeChild(index)"
                  >
                    Hapus
                  </UButton>
                </div>

                <div class="grid grid-cols-2 gap-4">
                  <UFormField
                    :name="`childs.${index}.name`"
                    label="Nama"
                    required
                  >
                    <UInput v-model="child.name" />
                  </UFormField>

                  <UFormField :name="`childs.${index}.phone`" label="No HP">
                    <UInput v-model="child.phone" />
                  </UFormField>

                  <UFormField
                    :name="`childs.${index}.gender`"
                    label="Jenis Kelamin"
                    required
                  >
                    <USelectMenu
                      v-model="child.gender"
                      :items="genderItems"
                      value-key="key"
                      label-key="label"
                      size="xl"
                      :ui="{ base: 'rounded-2xl' }"
                    />
                  </UFormField>

                  <UFormField
                    :name="`childs.${index}.dob`"
                    label="Tanggal Lahir"
                    required
                  >
                    <UInput v-model="child.dob" type="date" />
                  </UFormField>

                  <UFormField
                    :name="`childs.${index}.pob`"
                    label="Tempat Lahir"
                    required
                  >
                    <UInput v-model="child.pob" />
                  </UFormField>

                  <UFormField
                    :name="`childs.${index}.religion`"
                    label="Agama"
                    required
                  >
                    <USelectMenu
                      v-model="child.religion"
                      :items="religionOptions"
                      value-key="key"
                      label-key="label"
                      size="xl"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField :name="`childs.${index}.nik`" label="NIK">
                    <UInput v-model="child.nik" />
                  </UFormField>

                  <UFormField :name="`childs.${index}.job`" label="Pekerjaan">
                    <UInput v-model="child.job" />
                  </UFormField>

                  <UFormField :name="`childs.${index}.nationality`" label="Kewarganegaraan">
                    <USelectMenu
                      v-model="child.nationality"
                      :items="nationalityOptions"
                      value-key="key"
                      label-key="label"
                      size="xl"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField :name="`childs.${index}.last_education`" label="Pendidikan Terakhir">
                    <USelectMenu
                      v-model="child.last_education"
                      :items="educationOptions"
                      value-key="key"
                      label-key="label"
                      size="xl"
                      class="w-full"
                    />
                  </UFormField>
                </div>
              </div>
            </div>

            <div class="space-y-4">
              <div class="flex justify-between items-center">
                <h3 class="font-semibold">Anggota Lainnya</h3>
                <UButton type="button" @click="addOthers"
                  >Tambah Anggota</UButton
                >
              </div>

              <div
                v-for="(item, index) in form.others"
                :key="index"
                class="border rounded-xl p-4 space-y-4"
              >
                <div class="flex justify-between">
                  <h4 class="font-medium">Anggota {{ index + 1 }}</h4>
                  <UButton
                    type="button"
                    color="error"
                    variant="ghost"
                    @click="removeOthers(index)"
                  >
                    Hapus
                  </UButton>
                </div>

                <div class="grid grid-cols-2 gap-4">
                  <UFormField
                    :name="`others.${index}.name`"
                    label="Nama"
                    required
                  >
                    <UInput v-model="item.name" />
                  </UFormField>

                  <UFormField :name="`others.${index}.phone`" label="No HP">
                    <UInput v-model="item.phone" />
                  </UFormField>

                  <UFormField
                    :name="`others.${index}.gender`"
                    label="Jenis Kelamin"
                    required
                  >
                    <USelectMenu
                      v-model="item.gender"
                      :items="genderItems"
                      value-key="key"
                      label-key="label"
                      size="xl"
                      :ui="{ base: 'rounded-2xl' }"
                    />
                  </UFormField>

                  <UFormField
                    :name="`others.${index}.dob`"
                    label="Tanggal Lahir"
                    required
                  >
                    <UInput v-model="item.dob" type="date" />
                  </UFormField>

                  <UFormField
                    :name="`others.${index}.pob`"
                    label="Tempat Lahir"
                    required
                  >
                    <UInput v-model="item.pob" />
                  </UFormField>

                  <UFormField
                    :name="`others.${index}.religion`"
                    label="Agama"
                    required
                  >
                    <USelectMenu
                      v-model="item.religion"
                      :items="religionOptions"
                      value-key="key"
                      label-key="label"
                      size="xl"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField :name="`others.${index}.nik`" label="NIK">
                    <UInput v-model="item.nik" />
                  </UFormField>

                  <UFormField :name="`others.${index}.job`" label="Pekerjaan">
                    <UInput v-model="item.job" />
                  </UFormField>

                  <UFormField :name="`others.${index}.nationality`" label="Kewarganegaraan">
                    <USelectMenu
                      v-model="item.nationality"
                      :items="nationalityOptions"
                      value-key="key"
                      label-key="label"
                      size="xl"
                      class="w-full"
                    />
                  </UFormField>

                  <UFormField :name="`others.${index}.last_education`" label="Pendidikan Terakhir">
                    <USelectMenu
                      v-model="item.last_education"
                      :items="educationOptions"
                      value-key="key"
                      label-key="label"
                      size="xl"
                      class="w-full"
                    />
                  </UFormField>
                </div>
              </div>
            </div>

            <div class="flex justify-between pt-4">
              <UButton type="button" variant="soft" @click="prevStep">
                Kembali
              </UButton>
              <UButton type="button" @click="nextStep"> Lanjut </UButton>
            </div>
          </div>

          <!-- STEP 5 -->
          <div v-if="currentStep === 4" class="space-y-4">
            <div class="rounded-xl border p-4">
              <h3 class="font-semibold mb-2">Ringkasan Keluarga</h3>

              <div class="space-y-2 text-sm">
                <p><strong>Kategori:</strong> {{ form.category || '-' }}</p>
                <p><strong>Kepala:</strong> {{ form.head.name || '-' }}</p>
                <p><strong>Pasangan:</strong> {{ form.spouse?.name || '-' }}</p>
                <p><strong>Total Anak:</strong> {{ form.childs.length }}</p>
                <p><strong>Anggota Lain:</strong> {{ form.others.length }}</p>
              </div>
            </div>

            <div class="flex justify-between pt-4 border-t">
              <UButton type="button" variant="soft" @click="prevStep">
                Kembali
              </UButton>

              <div class="flex gap-3">
                <UButton type="button" variant="ghost" @click="isOpen = false">
                  Batal
                </UButton>

                <UButton type="submit" color="neutral" :loading="loading">
                  Simpan Keluarga
                </UButton>
              </div>
            </div>
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- Register Confirmation Modal -->
    <UModal v-model:open="isRegisterModalOpen" :ui="{ content: 'max-w-md' }">
      <template #header>
        <div class="flex items-center gap-2 font-bold text-gray-900">
          <UIcon
            :name="registerModalMode === 'resend' ? 'i-lucide-send' : 'i-lucide-user-check'"
            :class="registerModalMode === 'resend' ? 'text-warning-600' : 'text-success-600'"
          />
          <span>{{ registerModalMode === 'resend' ? 'Konfirmasi Kirim Ulang Welcome WA' : 'Konfirmasi Registrasi Keluarga' }}</span>
        </div>
      </template>

      <template #body>
        <div class="space-y-4">
          <p class="text-sm text-gray-700">
            <template v-if="registerModalMode === 'resend'">
              Apakah Anda yakin ingin mengirim ulang pesan selamat datang (Welcome WA) beserta informasi akun kepada keluarga ini?
            </template>
            <template v-else>
              Apakah Anda yakin ingin mendaftarkan keluarga ini (flag <strong>registered</strong> Kepala Keluarga &amp; Pasangan) dan mengirim pesan selamat datang via WhatsApp?
            </template>
          </p>

          <div class="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-2 text-sm">
            <div class="flex justify-between gap-2">
              <span class="text-gray-500">Unit Rumah</span>
              <span class="font-semibold text-gray-900 text-right">
                {{ registerTarget?.address ? `${registerTarget.address.type} ${registerTarget.address.kavling}` : '-' }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500">Kepala Keluarga</span>
              <span class="font-semibold text-gray-900 text-right">
                {{ registerTarget?.head || '-' }}
                <span v-if="registerTarget?.head_username" class="block text-xs font-mono text-gray-500">
                  {{ registerTarget.head_username }}
                </span>
              </span>
            </div>
            <div v-if="registerTarget?.spouse" class="flex justify-between gap-2">
              <span class="text-gray-500">Pasangan</span>
              <span class="font-semibold text-gray-900 text-right">
                {{ registerTarget.spouse }}
                <span v-if="registerTarget?.spouse_username" class="block text-xs font-mono text-gray-500">
                  {{ registerTarget.spouse_username }}
                </span>
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500">Nomor WA</span>
              <span class="font-mono font-semibold text-gray-900">
                {{ registerTarget?.head_phone || '-' }}
              </span>
            </div>
          </div>

          <div
            v-if="!registerWaCheck.valid"
            class="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800"
          >
            <UIcon name="i-lucide-alert-triangle" class="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p class="font-semibold">Nomor WhatsApp tidak valid</p>
              <p class="text-xs mt-0.5">
                {{ registerWaCheck.reason }}. Silakan lengkapi atau perbaiki nomor HP Kepala Keluarga melalui menu Edit terlebih dahulu.
              </p>
            </div>
          </div>

          <div
            v-else
            class="flex items-start gap-2.5 rounded-xl border border-success-200 bg-success-50 p-3 text-sm text-success-800"
          >
            <UIcon name="i-lucide-check-circle-2" class="w-5 h-5 shrink-0 text-success-600 mt-0.5" />
            <div>
              <p class="font-semibold">Nomor WhatsApp valid</p>
              <p class="text-xs mt-0.5">
                Pesan selamat datang akan dikirim ke <span class="font-mono font-semibold">{{ registerWaCheck.formatted }}</span>.
              </p>
            </div>
          </div>
        </div>
      </template>

      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            variant="ghost"
            color="neutral"
            label="Batal"
            @click="isRegisterModalOpen = false"
          />
          <UButton
            :color="registerModalMode === 'resend' ? 'warning' : 'success'"
            :label="registerModalMode === 'resend' ? 'Ya, Kirim Ulang WA' : 'Ya, Register & Kirim WA'"
            :disabled="!registerWaCheck.valid"
            :loading="loadingRegister"
            @click="handleRegisterFamily"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
