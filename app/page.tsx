'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { User } from '@supabase/supabase-js'

type Client = {
  id: string
  name: string
  tax_id: string | null
  email: string | null
  phone: string | null
  address: string | null
}

type LineItem = {
  id: string
  description: string
  quantity: number
  unit_price: number
  vat_rate: number
}

type DocumentRecord = {
  id: string
  client_id: string | null
  doc_type: 'quote' | 'invoice'
  doc_number: string
  issue_date: string
  status: string
  items: LineItem[]
  subtotal: number
  tax_amount: number
  irpf_rate: number
  irpf_amount: number
  total: number
  notes: string | null
  created_at: string
}

function formatEur(value: number) {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value) || 0)
}

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Navegación principal
  const [tab, setTab] = useState<'resumen' | 'documentos' | 'clientes' | 'perfil'>('documentos')

  // Perfil fiscal del profesional
  const [businessName, setBusinessName] = useState('')
  const [profileTaxId, setProfileTaxId] = useState('')
  const [profilePhone, setProfilePhone] = useState('')
  const [profileAddress, setProfileAddress] = useState('')
  const [iban, setIban] = useState('')
  const [invoiceSeries, setInvoiceSeries] = useState('F-2026-')
  const [quoteSeries, setQuoteSeries] = useState('P-2026-')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileMsg, setProfileMsg] = useState<string | null>(null)

  // Clientes (alta, edición y borrado)
  const [clients, setClients] = useState<Client[]>([])
  const [loadingClients, setLoadingClients] = useState(false)
  const [editingClientId, setEditingClientId] = useState<string | null>(null)
  const [clientName, setClientName] = useState('')
  const [clientTaxId, setClientTaxId] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [clientAddress, setClientAddress] = useState('')
  const [savingClient, setSavingClient] = useState(false)
  const [clientMsg, setClientMsg] = useState<string | null>(null)

  // Documentos (Presupuestos y Facturas)
  const [documents, setDocuments] = useState<DocumentRecord[]>([])
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [docType, setDocType] = useState<'quote' | 'invoice'>('quote')
  const [docNumber, setDocNumber] = useState('P-2026-001')
  const [issueDate, setIssueDate] = useState('')
  const [selectedClientId, setSelectedClientId] = useState('')
  const [irpfRate, setIrpfRate] = useState<number>(0)
  const [docNotes, setDocNotes] = useState('')
  const [items, setItems] = useState<LineItem[]>([
    {
      id: 'item-1',
      description: '',
      quantity: 1,
      unit_price: 0,
      vat_rate: 21,
    },
  ])
  const [savingDoc, setSavingDoc] = useState(false)
  const [docMsg, setDocMsg] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null)

  useEffect(() => {
    setIssueDate(new Date().toISOString().slice(0, 10))
  }, [])

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null)
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setLoading(false)
    })

    return () => {
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (user) {
      fetchProfile(user.id)
      fetchClients()
      fetchDocuments()
    } else {
      setClients([])
      setDocuments([])
    }
  }, [user])

  useEffect(() => {
    const countOfType = documents.filter((d) => d.doc_type === docType).length + 1
    const prefix = docType === 'quote' ? quoteSeries || 'P-2026-' : invoiceSeries || 'F-2026-'
    setDocNumber(`${prefix}${String(countOfType).padStart(3, '0')}`)
  }, [docType, quoteSeries, invoiceSeries, documents])

  async function fetchProfile(userId: string) {
    const { data } = await supabase
      .from('profiles')
      .select('business_name, tax_id, phone, address, iban, invoice_series, quote_series')
      .eq('id', userId)
      .maybeSingle()

    if (data) {
      setBusinessName(data.business_name ?? '')
      setProfileTaxId(data.tax_id ?? '')
      setProfilePhone(data.phone ?? '')
      setProfileAddress(data.address ?? '')
      setIban(data.iban ?? '')
      setInvoiceSeries(data.invoice_series ?? 'F-2026-')
      setQuoteSeries(data.quote_series ?? 'P-2026-')
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!user) return

    setSavingProfile(true)
    setProfileMsg(null)

    const { error } = await supabase.from('profiles').upsert({
      id: user.id,
      business_name: businessName.trim() || null,
      tax_id: profileTaxId.trim() || null,
      phone: profilePhone.trim() || null,
      address: profileAddress.trim() || null,
      iban: iban.trim() || null,
      invoice_series: invoiceSeries.trim() || 'F-2026-',
      quote_series: quoteSeries.trim() || 'P-2026-',
      updated_at: new Date().toISOString(),
    })

    if (error) {
      setProfileMsg(`No se pudo guardar el perfil: ${error.message}`)
    } else {
      setProfileMsg('Datos fiscales guardados correctamente.')
    }

    setSavingProfile(false)
  }

  async function fetchClients() {
    setLoadingClients(true)
    const { data, error } = await supabase
      .from('clients')
      .select('id, name, tax_id, email, phone, address')
      .order('created_at', { ascending: false })

    if (!error) {
      const list = data ?? []
      setClients(list)
      if (!selectedClientId && list.length > 0) {
        setSelectedClientId(list[0].id)
      }
    }
    setLoadingClients(false)
  }

  function startEditClient(client: Client) {
    setEditingClientId(client.id)
    setClientName(client.name)
    setClientTaxId(client.tax_id ?? '')
    setClientPhone(client.phone ?? '')
    setClientEmail(client.email ?? '')
    setClientAddress(client.address ?? '')
    setClientMsg(null)
  }

  function cancelEditClient() {
    setEditingClientId(null)
    setClientName('')
    setClientTaxId('')
    setClientPhone('')
    setClientEmail('')
    setClientAddress('')
    setClientMsg(null)
  }

  async function handleSaveClient(e: React.FormEvent) {
    e.preventDefault()
    if (!user || !clientName.trim()) return

    setSavingClient(true)
    setClientMsg(null)

    const payload = {
      name: clientName.trim(),
      tax_id: clientTaxId.trim() || null,
      phone: clientPhone.trim() || null,
      email: clientEmail.trim() || null,
      address: clientAddress.trim() || null,
    }

    const { error } = editingClientId
      ? await supabase.from('clients').update(payload).eq('id', editingClientId)
      : await supabase.from('clients').insert({ user_id: user.id, ...payload })

    if (error) {
      setClientMsg(`No se pudo guardar: ${error.message}`)
    } else {
      const wasEditing = Boolean(editingClientId)
      cancelEditClient()
      setClientMsg(wasEditing ? 'Cliente actualizado.' : 'Cliente guardado correctamente.')
      await fetchClients()
    }

    setSavingClient(false)
  }

  async function handleDeleteClient(client: Client) {
    if (!window.confirm(`¿Borrar al cliente "${client.name}"?`)) return

    const { error } = await supabase.from('clients').delete().eq('id', client.id)
    if (error) {
      setClientMsg(`No se pudo borrar: ${error.message}`)
    } else {
      if (editingClientId === client.id) cancelEditClient()
      if (selectedClientId === client.id) setSelectedClientId('')
      setClientMsg('Cliente eliminado.')
      await fetchClients()
    }
  }

  async function fetchDocuments() {
    setLoadingDocs(true)
    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setDocMsg(`Error al cargar documentos: ${error.message}`)
    } else {
      setDocuments((data as DocumentRecord[]) ?? [])
    }
    setLoadingDocs(false)
  }

  const totals = useMemo(() => {
    let subtotal = 0
    let taxAmount = 0

    for (const item of items) {
      const lineBase = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0)
      const lineVat = lineBase * ((Number(item.vat_rate) || 0) / 100)
      subtotal += lineBase
      taxAmount += lineVat
    }

    const irpfAmount = subtotal * ((Number(irpfRate) || 0) / 100)
    const total = subtotal + taxAmount - irpfAmount

    return {
      subtotal: Number(subtotal.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      irpfAmount: Number(irpfAmount.toFixed(2)),
      total: Number(total.toFixed(2)),
    }
  }, [items, irpfRate])

  function addLineItem() {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        description: '',
        quantity: 1,
        unit_price: 0,
        vat_rate: 21,
      },
    ])
  }

  function updateLineItem(id: string, field: keyof LineItem, value: string | number) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    )
  }

  function removeLineItem(id: string) {
    if (items.length <= 1) return
    setItems((prev) => prev.filter((item) => item.id !== id))
  }

  async function handleSaveDocument(e: React.FormEvent) {
    e.preventDefault()
    if (!user) return

    const validItems = items.filter((i) => i.description.trim().length > 0)
    if (validItems.length === 0) {
      setDocMsg('Añade al menos una partida con descripción.')
      return
    }

    setSavingDoc(true)
    setDocMsg(null)

    const effectiveDate = issueDate || new Date().toISOString().slice(0, 10)

    const { error } = await supabase.from('documents').insert({
      user_id: user.id,
      client_id: selectedClientId || null,
      doc_type: docType,
      doc_number: docNumber.trim(),
      issue_date: effectiveDate,
      status: docType === 'quote' ? 'enviado' : 'emitida',
      items: validItems,
      subtotal: totals.subtotal,
      tax_amount: totals.taxAmount,
      irpf_rate: Number(irpfRate) || 0,
      irpf_amount: totals.irpfAmount,
      total: totals.total,
      notes: docNotes.trim() || null,
    })

    if (error) {
      setDocMsg(`No se pudo guardar el documento: ${error.message}`)
    } else {
      setDocMsg(
        docType === 'quote'
          ? 'Presupuesto guardado correctamente.'
          : 'Factura emitida y guardada correctamente.'
      )
      setDocNotes('')
      setItems([
        {
          id: `item-${Date.now()}`,
          description: '',
          quantity: 1,
          unit_price: 0,
          vat_rate: 21,
        },
      ])
      await fetchDocuments()
    }

    setSavingDoc(false)
  }

  async function handleUpdateDocStatus(docId: string, newStatus: string) {
    const { error } = await supabase
      .from('documents')
      .update({ status: newStatus })
      .eq('id', docId)

    if (error) {
      setDocMsg(`Error al cambiar estado: ${error.message}`)
    } else {
      await fetchDocuments()
    }
  }

  async function handleDeleteDocument(doc: DocumentRecord) {
    if (!window.confirm(`¿Eliminar el documento ${doc.doc_number}?`)) return

    const { error } = await supabase.from('documents').delete().eq('id', doc.id)
    if (error) {
      setDocMsg(`No se pudo eliminar: ${error.message}`)
    } else {
      setDocMsg(`Documento ${doc.doc_number} eliminado.`)
      await fetchDocuments()
    }
  }

  async function convertQuoteToInvoice(quote: DocumentRecord) {
    if (!user) return
    const nextInvoiceCount = documents.filter((d) => d.doc_type === 'invoice').length + 1
    const newNumber = `${invoiceSeries || 'F-2026-'}${String(nextInvoiceCount).padStart(3, '0')}`
    const todayStr = issueDate || new Date().toISOString().slice(0, 10)

    const { error } = await supabase.from('documents').insert({
      user_id: user.id,
      client_id: quote.client_id,
      doc_type: 'invoice',
      doc_number: newNumber,
      issue_date: todayStr,
      status: 'emitida',
      items: quote.items,
      subtotal: quote.subtotal,
      tax_amount: quote.tax_amount,
      irpf_rate: quote.irpf_rate,
      irpf_amount: quote.irpf_amount,
      total: quote.total,
      notes: quote.notes,
    })

    if (error) {
      setDocMsg(`Error al convertir a factura: ${error.message}`)
    } else {
      await supabase.from('documents').update({ status: 'aceptado' }).eq('id', quote.id)
      setDocMsg(`Presupuesto ${quote.doc_number} convertido en factura ${newNumber}.`)
      await fetchDocuments()
    }
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setFeedback(null)

    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setFeedback(error.message)
    } else {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) {
        setFeedback(error.message)
      } else {
        setFeedback('Cuenta creada. Inicia sesión con tus datos.')
      }
    }

    setSubmitting(false)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    setFeedback(null)
  }

  const quotesCount = documents.filter((d) => d.doc_type === 'quote').length
  const invoicesCount = documents.filter((d) => d.doc_type === 'invoice').length
  const totalInvoiced = documents
    .filter((d) => d.doc_type === 'invoice' && d.status !== 'anulada')
    .reduce((acc, d) => acc + Number(d.total || 0), 0)
  const totalPaid = documents
    .filter((d) => d.doc_type === 'invoice' && d.status === 'pagada')
    .reduce((acc, d) => acc + Number(d.total || 0), 0)

  if (previewDoc) {
    const client = clients.find((c) => c.id === previewDoc.client_id)

    return (
      <div className="min-h-screen bg-slate-900 p-4 sm:p-8">
        <div className="no-print max-w-2xl mx-auto mb-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setPreviewDoc(null)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700"
          >
            ← Volver al panel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
          >
            Imprimir / Guardar PDF
          </button>
        </div>

        <article className="print-sheet max-w-2xl mx-auto bg-white text-slate-900 rounded-xl shadow-xl p-6 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="text-xs uppercase tracking-wider font-bold text-amber-600">
                {previewDoc.doc_type === 'quote' ? 'PRESUPUESTO' : 'FACTURA'}
              </p>
              <h1 className="text-2xl font-bold text-slate-950 mt-0.5">
                {previewDoc.doc_number}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Fecha de emisión: {previewDoc.issue_date}
              </p>
            </div>

            <div className="sm:text-right text-xs space-y-0.5">
              <p className="font-bold text-sm text-slate-950">
                {businessName || 'Profesional / Empresa'}
              </p>
              {profileTaxId && <p>NIF/CIF: {profileTaxId}</p>}
              {profileAddress && <p>{profileAddress}</p>}
              {profilePhone && <p>Tel: {profilePhone}</p>}
              {user?.email && <p>{user.email}</p>}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs space-y-1">
            <p className="uppercase tracking-wider text-[10px] font-bold text-slate-400">
              Cliente
            </p>
            <p className="font-bold text-sm text-slate-950">
              {client?.name || 'Cliente general'}
            </p>
            {client?.tax_id && <p>NIF/CIF: {client.tax_id}</p>}
            {client?.address && <p>{client.address}</p>}
            {(client?.phone || client?.email) && (
              <p>{[client.phone, client.email].filter(Boolean).join(' · ')}</p>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-slate-300 text-slate-600">
                  <th className="py-2 pr-2">Concepto / Trabajo</th>
                  <th className="py-2 px-2 text-right">Cant.</th>
                  <th className="py-2 px-2 text-right">Precio</th>
                  <th className="py-2 px-2 text-right">IVA</th>
                  <th className="py-2 pl-2 text-right">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {previewDoc.items?.map((item) => {
                  const base = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0)
                  return (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-2 font-medium text-slate-900">
                        {item.description}
                      </td>
                      <td className="py-2.5 px-2 text-right">{item.quantity}</td>
                      <td className="py-2.5 px-2 text-right">
                        {formatEur(item.unit_price)}
                      </td>
                      <td className="py-2.5 px-2 text-right">{item.vat_rate}%</td>
                      <td className="py-2.5 pl-2 text-right font-semibold">
                        {formatEur(base)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <div className="w-full sm:w-64 space-y-1.5 text-xs border-t border-slate-200 pt-4">
              <div className="flex justify-between">
                <span className="text-slate-600">Base imponible</span>
                <span className="font-medium">{formatEur(previewDoc.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">IVA</span>
                <span className="font-medium">{formatEur(previewDoc.tax_amount)}</span>
              </div>
              {Number(previewDoc.irpf_amount) > 0 && (
                <div className="flex justify-between text-red-700">
                  <span>Retención IRPF ({previewDoc.irpf_rate}%)</span>
                  <span>-{formatEur(previewDoc.irpf_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-950 border-t border-slate-300 pt-2">
                <span>TOTAL</span>
                <span>{formatEur(previewDoc.total)}</span>
              </div>
            </div>
          </div>

          {(previewDoc.notes || (previewDoc.doc_type === 'invoice' && iban)) && (
            <div className="border-t border-slate-200 pt-4 text-xs text-slate-600 space-y-1">
              {previewDoc.doc_type === 'invoice' && iban && (
                <p>
                  <span className="font-semibold text-slate-800">Forma de pago / IBAN:</span>{' '}
                  {iban}
                </p>
              )}
              {previewDoc.notes && (
                <p>
                  <span className="font-semibold text-slate-800">Observaciones:</span>{' '}
                  {previewDoc.notes}
                </p>
              )}
            </div>
          )}
        </article>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-lg w-full mx-auto space-y-5">
        <header className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-amber-400 font-semibold">
              Facturación · Gremios
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              {businessName || 'Panel de Obra'}
            </h1>
          </div>
          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 transition"
            >
              Salir
            </button>
          )}
        </header>

        {loading ? (
          <p className="text-sm text-slate-400">Cargando sesión...</p>
        ) : user ? (
          <>
            <nav className="grid grid-cols-4 gap-1 rounded-xl bg-slate-900 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setTab('resumen')}
                className={`py-2 text-[11px] font-semibold rounded-lg transition ${
                  tab === 'resumen'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Resumen
              </button>
              <button
                type="button"
                onClick={() => setTab('documentos')}
                className={`py-2 text-[11px] font-semibold rounded-lg transition ${
                  tab === 'documentos'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Docs ({documents.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('clientes')}
                className={`py-2 text-[11px] font-semibold rounded-lg transition ${
                  tab === 'clientes'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Clientes ({clients.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('perfil')}
                className={`py-2 text-[11px] font-semibold rounded-lg transition ${
                  tab === 'perfil'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Empresa
              </button>
            </nav>

            {tab === 'resumen' ? (
              <section className="space-y-4">
                <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-4 space-y-1">
                  <p className="text-xs text-emerald-400 font-medium">Profesional conectado</p>
                  <p className="text-sm font-semibold">{businessName || 'Sin nombre fiscal aún'}</p>
                  <p className="text-xs text-slate-300 break-all">{user.email}</p>
                  {profileTaxId && (
                    <p className="text-xs text-slate-400">NIF/CIF: {profileTaxId}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                    <p className="text-[11px] text-slate-400">Facturado total</p>
                    <p className="text-xl font-bold text-amber-400 mt-1">
                      {formatEur(totalInvoiced)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                    <p className="text-[11px] text-slate-400">Cobrado (pagadas)</p>
                    <p className="text-xl font-bold text-emerald-400 mt-1">
                      {formatEur(totalPaid)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                    <p className="text-[11px] text-slate-400">Presupuestos</p>
                    <p className="text-xl font-semibold mt-1">{quotesCount}</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                    <p className="text-[11px] text-slate-400">Facturas / Clientes</p>
                    <p className="text-xl font-semibold mt-1">
                      {invoicesCount} / {clients.length}
                    </p>
                  </div>
                </div>
              </section>
            ) : tab === 'documentos' ? (
              <section className="space-y-5">
                <form
                  onSubmit={handleSaveDocument}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3.5"
                >
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950 p-1 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setDocType('quote')}
                      className={`py-2 text-xs font-semibold rounded-md transition ${
                        docType === 'quote'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400'
                      }`}
                    >
                      Nuevo Presupuesto
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocType('invoice')}
                      className={`py-2 text-xs font-semibold rounded-md transition ${
                        docType === 'invoice'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400'
                      }`}
                    >
                      Nueva Factura
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Número</label>
                      <input
                        type="text"
                        required
                        value={docNumber}
                        onChange={(e) => setDocNumber(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Fecha</label>
                      <input
                        type="date"
                        required
                        value={issueDate}
                        onChange={(e) => setIssueDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Cliente</label>
                    {clients.length === 0 ? (
                      <p className="text-xs text-amber-300">
                        Crea primero un cliente en la pestaña Clientes.
                      </p>
                    ) : (
                      <select
                        value={selectedClientId}
                        onChange={(e) => setSelectedClientId(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      >
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-amber-400">
                        Partidas y materiales
                      </label>
                      <button
                        type="button"
                        onClick={addLineItem}
                        className="text-xs font-semibold text-amber-300 hover:underline"
                      >
                        + Añadir línea
                      </button>
                    </div>

                    {items.map((item, idx) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">Línea {idx + 1}</span>
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeLineItem(item.id)}
                              className="text-[11px] text-red-400 hover:underline"
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          required
                          value={item.description}
                          onChange={(e) =>
                            updateLineItem(item.id, 'description', e.target.value)
                          }
                          placeholder="Ej. Sustitución cuadro eléctrico y magnetotérmicos"
                          className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                        />
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-400">Cant.</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.quantity}
                              onChange={(e) =>
                                updateLineItem(item.id, 'quantity', Number(e.target.value))
                              }
                              className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400">
                              Precio (€)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.unit_price}
                              onChange={(e) =>
                                updateLineItem(item.id, 'unit_price', Number(e.target.value))
                              }
                              className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-400">IVA %</label>
                            <select
                              value={item.vat_rate}
                              onChange={(e) =>
                                updateLineItem(item.id, 'vat_rate', Number(e.target.value))
                              }
                              className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                            >
                              <option value={21}>21%</option>
                              <option value={10}>10% (Reforma)</option>
                              <option value={4}>4%</option>
                              <option value={0}>0% (Exento)</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Retención IRPF
                      </label>
                      <select
                        value={irpfRate}
                        onChange={(e) => setIrpfRate(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      >
                        <option value={0}>Sin IRPF (0%)</option>
                        <option value={15}>15% (Autónomo general)</option>
                        <option value={7}>7% (Nuevo autónomo)</option>
                      </select>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 text-right">
                      <p className="text-[10px] text-slate-400">
                        Base {formatEur(totals.subtotal)} + IVA {formatEur(totals.taxAmount)}
                      </p>
                      <p className="text-base font-bold text-amber-400">
                        {formatEur(totals.total)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Notas o validez (opcional)
                    </label>
                    <input
                      type="text"
                      value={docNotes}
                      onChange={(e) => setDocNotes(e.target.value)}
                      placeholder="Ej. Presupuesto válido por 15 días. Garantía de 2 años."
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  {docMsg && (
                    <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded-lg p-2.5">
                      {docMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingDoc}
                    className="w-full rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-semibold py-2.5 text-sm transition"
                  >
                    {savingDoc
                      ? 'Guardando...'
                      : docType === 'quote'
                      ? 'Guardar presupuesto'
                      : 'Emitir factura'}
                  </button>
                </form>

                <div className="space-y-2.5">
                  <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                    Historial ({documents.length})
                  </h2>

                  {loadingDocs ? (
                    <p className="text-xs text-slate-400">Cargando documentos...</p>
                  ) : documents.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-400">
                      Aún no has creado presupuestos ni facturas.
                    </div>
                  ) : (
                    documents.map((doc) => {
                      const client = clients.find((c) => c.id === doc.client_id)
                      return (
                        <div
                          key={doc.id}
                          className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span
                                className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded mr-2 ${
                                  doc.doc_type === 'quote'
                                    ? 'bg-sky-950 text-sky-300 border border-sky-800'
                                    : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                }`}
                              >
                                {doc.doc_type === 'quote' ? 'Presupuesto' : 'Factura'}
                              </span>
                              <span className="text-sm font-bold text-white">
                                {doc.doc_number}
                              </span>
                              <p className="text-xs text-slate-300 mt-1">
                                {client?.name || 'Cliente sin asignar'} · {doc.issue_date}
                              </p>
                            </div>
                            <p className="text-sm font-bold text-amber-400">
                              {formatEur(doc.total)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-white"
                            >
                              Ver / PDF
                            </button>

                            {doc.doc_type === 'quote' && (
                              <button
                                type="button"
                                onClick={() => convertQuoteToInvoice(doc)}
                                className="rounded-lg border border-emerald-800 bg-emerald-950/60 hover:bg-emerald-900/60 px-3 py-1.5 text-xs font-medium text-emerald-300"
                              >
                                Convertir a factura
                              </button>
                            )}

                            <select
                              value={doc.status}
                              onChange={(e) => handleUpdateDocStatus(doc.id, e.target.value)}
                              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
                            >
                              {doc.doc_type === 'quote' ? (
                                <>
                                  <option value="enviado">Enviado</option>
                                  <option value="aceptado">Aceptado</option>
                                  <option value="anulada">Rechazado</option>
                                </>
                              ) : (
                                <>
                                  <option value="emitida">Emitida</option>
                                  <option value="pagada">Pagada</option>
                                  <option value="anulada">Anulada</option>
                                </>
                              )}
                            </select>

                            <button
                              type="button"
                              onClick={() => handleDeleteDocument(doc)}
                              className="ml-auto rounded-lg border border-red-900/60 bg-red-950/30 hover:bg-red-900/40 px-2.5 py-1.5 text-xs text-red-300"
                            >
                              Borrar
                            </button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </section>
            ) : tab === 'clientes' ? (
              <section className="space-y-5">
                <form
                  onSubmit={handleSaveClient}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-amber-400">
                      {editingClientId ? 'Editar cliente' : 'Nuevo cliente'}
                    </h2>
                    {editingClientId && (
                      <button
                        type="button"
                        onClick={cancelEditClient}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Cancelar edición
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Nombre o Razón Social *
                    </label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Ej. Comunidad Calle Betis 14 / Juan Pérez"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">NIF / CIF</label>
                      <input
                        type="text"
                        value={clientTaxId}
                        onChange={(e) => setClientTaxId(e.target.value)}
                        placeholder="B12345678"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Teléfono</label>
                      <input
                        type="tel"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="600 123 456"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="cliente@correo.es"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Dirección fiscal / de obra
                    </label>
                    <input
                      type="text"
                      value={clientAddress}
                      onChange={(e) => setClientAddress(e.target.value)}
                      placeholder="Calle, número, localidad"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  {clientMsg && (
                    <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded-lg p-2.5">
                      {clientMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingClient}
                    className="w-full rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-semibold py-2.5 text-sm transition"
                  >
                    {savingClient
                      ? 'Guardando...'
                      : editingClientId
                      ? 'Actualizar cliente'
                      : 'Guardar cliente'}
                  </button>
                </form>

                <div className="space-y-2.5">
                  <h2 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                    Cartera de clientes ({clients.length})
                  </h2>

                  {loadingClients ? (
                    <p className="text-xs text-slate-400">Cargando clientes...</p>
                  ) : clients.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-400">
                      Aún no tienes clientes guardados. Añade el primero arriba.
                    </div>
                  ) : (
                    clients.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-white">{c.name}</p>
                          {c.tax_id && (
                            <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                              {c.tax_id}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {[c.phone, c.email].filter(Boolean).join(' · ') || 'Sin contacto'}
                        </p>
                        {c.address && (
                          <p className="text-xs text-slate-500">{c.address}</p>
                        )}
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => startEditClient(c)}
                            className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1 text-xs text-white"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClient(c)}
                            className="rounded-lg border border-red-900/60 bg-red-950/30 hover:bg-red-900/40 px-3 py-1 text-xs text-red-300"
                          >
                            Borrar
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            ) : (
              <section className="space-y-4">
                <form
                  onSubmit={handleSaveProfile}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
                >
                  <div>
                    <h2 className="text-sm font-semibold text-amber-400">
                      Datos fiscales del emisor
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Aparecerán en la cabecera de tus presupuestos y facturas.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Nombre fiscal o Razón Social *
                    </label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Ej. Electricidad Sánchez SL / Julián Sánchez"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">NIF / CIF *</label>
                      <input
                        type="text"
                        required
                        value={profileTaxId}
                        onChange={(e) => setProfileTaxId(e.target.value)}
                        placeholder="12345678Z"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Teléfono profesional
                      </label>
                      <input
                        type="tel"
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value)}
                        placeholder="600 000 000"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Domicilio fiscal *
                    </label>
                    <input
                      type="text"
                      required
                      value={profileAddress}
                      onChange={(e) => setProfileAddress(e.target.value)}
                      placeholder="Calle, CP, Municipio, Provincia"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      IBAN para cobro por transferencia (opcional)
                    </label>
                    <input
                      type="text"
                      value={iban}
                      onChange={(e) => setIban(e.target.value)}
                      placeholder="ES00 0000 0000 00 0000000000"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Serie presupuestos
                      </label>
                      <input
                        type="text"
                        value={quoteSeries}
                        onChange={(e) => setQuoteSeries(e.target.value)}
                        placeholder="P-2026-"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Serie facturas
                      </label>
                      <input
                        type="text"
                        value={invoiceSeries}
                        onChange={(e) => setInvoiceSeries(e.target.value)}
                        placeholder="F-2026-"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {profileMsg && (
                    <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded-lg p-2.5">
                      {profileMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-semibold py-2.5 text-sm transition"
                  >
                    {savingProfile ? 'Guardando...' : 'Guardar datos de mi empresa'}
                  </button>
                </form>
              </section>
            )}
          </>
        ) : (
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setFeedback(null)
                }}
                className={`py-2 text-xs font-semibold rounded-md transition ${
                  mode === 'login' ? 'bg-amber-400 text-slate-950' : 'text-slate-400'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup')
                  setFeedback(null)
                }}
                className={`py-2 text-xs font-semibold rounded-md transition ${
                  mode === 'signup' ? 'bg-amber-400 text-slate-950' : 'text-slate-400'
                }`}
              >
                Crear cuenta
              </button>
            </div>

            <form onSubmit={handleAuth} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Correo electrónico</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="taller@ejemplo.es"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Contraseña</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              {feedback && (
                <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded-lg p-2.5">
                  {feedback}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-semibold py-2.5 text-sm transition"
              >
                {submitting
                  ? 'Procesando...'
                  : mode === 'login'
                  ? 'Entrar'
                  : 'Registrar cuenta'}
              </button>
            </form>
          </section>
        )}
      </div>

      <footer className="max-w-lg w-full mx-auto pt-6 text-xs text-slate-500">
        Datos aislados por profesional mediante RLS en Supabase.
      </footer>
    </main>
  )
}