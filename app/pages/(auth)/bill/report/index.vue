<script setup lang="ts">
import { watchWithFilter, debounceFilter } from '@vueuse/core'
import { perPageLimit } from '~/const/utils'
import AdvancePaymentModal from '~/components/bill/AdvancePaymentModal.vue'

const { user } = useAuth()
const { dropdownRT, getDropdownRT } = useApiDropdown()
const { reveal: confirm } = useConfirmService()

definePageMeta({
  middleware: ['auth']
})

// --- ROLE PERMISSION ---
const canManageAdvancePayment = computed(() => {
  const roles = user.value?.roles || []
  const category = user.value?.person?.category
  return roles.includes('sa') || roles.includes('em') || category === 'em'
})

// --- STATE ---
const search = ref('')
const selectedRT = ref()
const selectedWaStatus = ref<string | undefined>(undefined)
const loading = ref(false)
const dataFinancialStatements = ref<any[]>([])
const loadingBlast = ref(false)
const loadingSendSingleWa = ref(false)
const isSendWaModalOpen = ref(false)
const waTarget = ref<any>(null)
const toast = useToast()
const isAdvanceModalOpen = ref(false)

const waStatusFilterOptions = [
  { key: 'need_send', label: 'Perlu Dikirim / Berubah' },
  { key: 'sent', label: 'Sudah Terkirim (Belum Berubah)' }
]

const pagination = ref({
  current_page: 1,
  last_page: 1,
  per_page: 10,
  total: 0
})

const bill = ref({
  unpaid: 0
})

// --- TABLE COLUMNS ---
// Disesuaikan dengan payload dari /finance/bill
const columnsFinancialStatements = [
  { accessorKey: 'unit', header: 'Unit / Kavling' },
  { accessorKey: 'name', header: 'Nama Penghuni' },
  { accessorKey: 'total_ipl', header: 'Tagihan IPL' },
  { accessorKey: 'total_pam', header: 'Tagihan Air Artetis' },
  { accessorKey: 'total_dues', header: 'Iuran RW' },
  { accessorKey: 'total', header: 'Total Tagihan' },
  { accessorKey: 'action', header: 'Aksi' }
]

// --- API ACTIONS ---
const getData = async () => {
  loading.value = true
  try {
    const res = await useApi('/finance/bill', {
      params: {
        rt: selectedRT.value,
        wa_status: selectedWaStatus.value,
        search: search.value,
        page: pagination.value.current_page,
        limit: pagination.value.per_page
      },
      method: 'GET'
    })

    if (res.status === 1) {
      dataFinancialStatements.value = res.data
      if (res.pagination) { pagination.value = { ...res.pagination } }
    }
  } catch (err) {
    console.error('Fetch error:', err)
  } finally {
    loading.value = false
  }
}

const waPhoneCheck = computed(() => validateWaNumber(waTarget.value?.phone))

const formatWaSentAt = (val?: string | null): string => {
  if (!val) return '-'
  const normalized = val.includes('T') ? val : val.replace(' ', 'T')
  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return val
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(parsed)
}

const getWaTooltipText = (row: any): string => {
  if (row.wa_action === 'resend') {
    return `Terakhir dikirim ${formatWaSentAt(row.wa_last_sent_at)} (tagihan belum berubah)`
  }
  if (row.wa_bill_changed) {
    return `Tagihan berubah sejak pengiriman terakhir (${formatWaSentAt(row.wa_last_sent_at)})`
  }
  return 'Kirim tagihan via WhatsApp'
}

const openSendWaModal = (row: any) => {
  waTarget.value = row
  isSendWaModalOpen.value = true
}

const handleSendSingleWa = async () => {
  if (!waTarget.value || !waPhoneCheck.value.valid) return

  loadingSendSingleWa.value = true
  try {
    const res = await useApi(`/finance/bill/${waTarget.value.id}/wa`, {
      method: 'POST'
    })

    if (res.status === 1) {
      toast.add({
        title: 'Berhasil!',
        description: `Tagihan WhatsApp berhasil dikirim ke ${waTarget.value.name}.`,
        icon: 'i-lucide-check-circle',
        color: 'success'
      })
      isSendWaModalOpen.value = false
      getData()
    }
  } catch (err: any) {
    toast.add({
      title: 'Gagal mengirim WhatsApp',
      description: err?.data?.message || err?.message || 'Terjadi kesalahan saat mengirim pesan tagihan.',
      color: 'error'
    })
  } finally {
    loadingSendSingleWa.value = false
  }
}

const handleBlastWA = async () => {
  const confirmSend = await confirm({
    title: 'Konfirmasi Blast WhatsApp',
    description: `Tindakan ini akan mengirimkan pesan tagihan kepada seluruh warga yang memiliki tunggakan. Pastikan data tagihan sudah divalidasi sebelum melanjutkan.`,
    confirmLabel: 'Ya, Kirim Sekarang',
    cancelLabel: 'Batal',
    color: 'primary'
  })

  if (!confirmSend) return

  loadingBlast.value = true
  try {
    const res = await useApi('/finance/bill/wa', {
      method: 'POST',
      body: {
        rt: selectedRT.value,
        search: search.value
      }
    })

    if (res.status === 1) {
      toast.add({
        title: 'Berhasil!',
        description: 'Notifikasi WhatsApp sedang dikirim ke antrean blast.',
        icon: 'i-lucide-check-circle',
        color: 'success'
      })
    }
  } finally {
    loadingBlast.value = false
  }
}

const getDataBill = async () => {
  loading.value = true
  try {
    const res = await useApi('/finance/bill-detail', {
      method: 'GET'
    })

    if (res.status === 1) {
      bill.value.unpaid = res.data.unpaid
    }
  } catch (err) {
    console.error('Fetch error:', err)
  } finally {
    loading.value = false
  }
}

const showDetailHandler = async (data: any) => {
  navigateTo(`/bill/report/${data.id}?name=${encodeURIComponent(data.name)}`)
}
const handlePageChange = (page: number) => {
  pagination.value.current_page = page
  getData()
}

const navigateToTagihanDetail = () => {
  navigateTo('/bill/pdam')
}

const handleAdvanceSuccess = () => {
  getData()
  getDataBill()
}

watchWithFilter(
  search,
  () => {
    pagination.value.current_page = 1
    getData()
  },
  {
    eventFilter: debounceFilter(1000)
  }
)

watch(
  () => pagination.value.per_page,
  () => {
    pagination.value.current_page = 1
    getData()
  }
)

onMounted(() => {
  getDataBill()
  getDropdownRT()
  getData()
})
</script>

<template>
  <div class="space-y-6">
    <ConfirmDialog />

    <div
      class="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-2xl shadow-sm border border-gray-100"
    >
      <div class="flex flex-wrap gap-2">
        <USelectMenu
          v-model="selectedRT"
          placeholder="Filter RT"
          :items="dropdownRT"
          value-key="key"
          label-key="label"
          clear
          searchable
          class="w-full md:w-48"
          @change="
            () => {
              pagination.current_page = 1
              getData()
            }
          "
        />

        <USelectMenu
          v-model="selectedWaStatus"
          placeholder="Filter Status WA"
          :items="waStatusFilterOptions"
          value-key="key"
          label-key="label"
          clear
          class="w-full md:w-60"
          @change="
            () => {
              pagination.current_page = 1
              getData()
            }
          "
        />

        <UFormField>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Cari nama atau username..."
            block
            class="w-full md:w-64"
          />
        </UFormField>
      </div>

      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="canManageAdvancePayment"
          color="primary"
          variant="solid"
          icon="i-lucide-calendar-plus"
          @click="isAdvanceModalOpen = true"
        >
          Bayar di Muka (Advance)
        </UButton>

        <UButton
          color="success"
          variant="soft"
          icon="i-mdi-whatsapp"
          :loading="loadingBlast"
          @click="handleBlastWA"
        >
          Blast Notif Tagihan
        </UButton>

        <UButton
          color="neutral"
          variant="outline"
          icon="i-mdi-plus-circle-outline"
          @click="navigateToTagihanDetail"
        >
          Kelola Tagihan Air
        </UButton>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div
        class="flex items-center gap-4 p-6 border border-primary-200 rounded-2xl bg-primary-50/50"
      >
        <div class="p-2 flex items-center bg-primary-500 rounded-xl text-white">
          <UIcon name="i-material-symbols-money-bag" class="size-8" />
        </div>
        <div>
          <div class="text-sm text-primary-600 font-medium">
            Total Tagihan Bulan Ini
          </div>
          <div class="font-bold text-2xl text-primary-900">
            {{ formatCurrency(bill.unpaid) }}
          </div>
        </div>
      </div>
    </div>

    <div
      class="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm"
    >
      <UTable
        :data="dataFinancialStatements"
        :columns="columnsFinancialStatements"
        :loading="loading"
        :ui="{
          thead: 'bg-gray-50/50',
          th: 'text-xs uppercase tracking-wider whitespace-nowrap',
          td: 'whitespace-nowrap'
        }"
      >
        <template #unit-cell="{ row }">
          <UBadge variant="subtle" color="primary" size="sm" class="font-bold">
            {{ row.original.type }} - {{ row.original.kavling }}
          </UBadge>
        </template>

        <template #name-cell="{ row }">
          <div class="flex flex-col">
            <span class="font-semibold text-gray-900">{{ row.original.name }}</span>
            <span
              v-if="row.original.username"
              class="text-[11px] font-mono text-gray-500"
            >
              @{{ row.original.username }}
            </span>
          </div>
        </template>

        <template #total_ipl-cell="{ row }">
          <div class="flex flex-col">
            <span class="font-mono text-gray-600">{{
              formatCurrency(row.original.total_ipl)
            }}</span>
            <span
              v-if="row.original.total_discount > 0"
              class="text-[10px] text-emerald-600 font-medium"
            >
              Hemat: {{ formatCurrency(row.original.total_discount) }}
            </span>
          </div>
        </template>

        <template #total_pam-cell="{ row }">
          <span class="font-mono text-gray-600">{{
            formatCurrency(row.original.total_pam)
          }}</span>
        </template>

        <template #total_dues-cell="{ row }">
          <span class="font-mono text-gray-600">{{
            formatCurrency(row.original.total_dues)
          }}</span>
        </template>

        <template #total-cell="{ row }">
          <span class="font-mono text-primary-700 font-bold">{{
            formatCurrency(row.original.total)
          }}</span>
        </template>

        <template #action-cell="{ row }">
          <div class="flex items-center gap-1.5">
            <UTooltip
              v-if="Number(row.original.total) > 0"
              :text="getWaTooltipText(row.original)"
            >
              <UButton
                icon="i-mdi-whatsapp"
                size="xs"
                :color="row.original.wa_action === 'resend' ? 'neutral' : 'success'"
                :variant="row.original.wa_action === 'resend' ? 'outline' : 'soft'"
                :label="row.original.wa_action === 'resend' ? 'Resend' : 'Send'"
                @click="openSendWaModal(row.original)"
              />
            </UTooltip>

            <UTooltip text="Lihat Detail Histori">
              <UButton
                icon="i-lucide-eye"
                variant="ghost"
                color="neutral"
                @click="showDetailHandler(row.original)"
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
        v-model="pagination.current_page"
        :total="pagination.total"
        :items-per-page="pagination.per_page"
        @update:page="handlePageChange"
      />
    </div>

    <!-- Modal Pembayaran di Muka (Advance Billing) -->
    <AdvancePaymentModal
      v-model="isAdvanceModalOpen"
      @success="handleAdvanceSuccess"
    />

    <!-- Modal Konfirmasi Kirim WA Tagihan Per User -->
    <UModal v-model:open="isSendWaModalOpen" :ui="{ content: 'max-w-md' }">
      <template #header>
        <div class="flex items-center gap-2 font-bold text-gray-900">
          <UIcon
            name="i-mdi-whatsapp"
            :class="waTarget?.wa_action === 'resend' ? 'text-gray-600' : 'text-success-600'"
          />
          <span>
            {{ waTarget?.wa_action === 'resend' ? 'Konfirmasi Kirim Ulang WA Tagihan' : 'Konfirmasi Kirim WA Tagihan' }}
          </span>
        </div>
      </template>

      <template #body>
        <div class="space-y-4">
          <p class="text-sm text-gray-700">
            Apakah Anda yakin ingin mengirim informasi tagihan melalui WhatsApp kepada penghuni berikut?
          </p>

          <div class="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-2 text-sm">
            <div class="flex justify-between gap-2">
              <span class="text-gray-500">Unit Rumah</span>
              <span class="font-semibold text-gray-900 text-right">
                {{ waTarget ? `${waTarget.type} - ${waTarget.kavling}` : '-' }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500">Nama Penghuni</span>
              <span class="font-semibold text-gray-900 text-right">
                {{ waTarget?.name || '-' }}
                <span v-if="waTarget?.username" class="block text-xs font-mono text-gray-500">
                  @{{ waTarget.username }}
                </span>
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500">Nomor WA</span>
              <span class="font-mono font-semibold text-gray-900">
                {{ waTarget?.phone || '-' }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-gray-500">Total Tagihan</span>
              <span class="font-mono font-bold text-primary-700">
                {{ formatCurrency(waTarget?.total || 0) }}
              </span>
            </div>
            <div v-if="waTarget?.wa_last_sent_at" class="flex justify-between gap-2">
              <span class="text-gray-500">Terakhir Dikirim</span>
              <span class="text-xs font-medium text-gray-700 text-right">
                {{ formatWaSentAt(waTarget.wa_last_sent_at) }}
              </span>
            </div>
          </div>

          <div
            v-if="waTarget?.wa_bill_changed"
            class="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800"
          >
            <UIcon name="i-lucide-file-diff" class="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p class="font-semibold">Ada perubahan tagihan</p>
              <p class="text-xs mt-0.5">
                Data tagihan berubah sejak pengiriman WA terakhir pada {{ formatWaSentAt(waTarget.wa_last_sent_at) }}.
              </p>
            </div>
          </div>

          <div
            v-else-if="waTarget?.wa_action === 'resend'"
            class="flex items-start gap-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700"
          >
            <UIcon name="i-lucide-info" class="w-5 h-5 shrink-0 text-gray-500 mt-0.5" />
            <div>
              <p class="font-semibold">Tagihan belum berubah</p>
              <p class="text-xs mt-0.5">
                Belum ada perubahan tagihan sejak pengiriman terakhir pada {{ formatWaSentAt(waTarget.wa_last_sent_at) }}.
              </p>
            </div>
          </div>

          <div
            v-if="!waPhoneCheck.valid"
            class="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800"
          >
            <UIcon name="i-lucide-alert-triangle" class="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p class="font-semibold">Nomor WhatsApp tidak valid</p>
              <p class="text-xs mt-0.5">
                {{ waPhoneCheck.reason }}. Silakan lengkapi atau perbaiki nomor HP penghuni terlebih dahulu.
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
                Pesan tagihan akan dikirim ke <span class="font-mono font-semibold">{{ waPhoneCheck.formatted }}</span>.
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
            @click="isSendWaModalOpen = false"
          />
          <UButton
            :color="waTarget?.wa_action === 'resend' ? 'neutral' : 'success'"
            :label="waTarget?.wa_action === 'resend' ? 'Ya, Kirim Ulang WA' : 'Ya, Kirim WA'"
            :disabled="!waPhoneCheck.valid"
            :loading="loadingSendSingleWa"
            @click="handleSendSingleWa"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
