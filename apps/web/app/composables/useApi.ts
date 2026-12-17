import type {
  Customer,
  CustomerQuery,
  DashboardStats,
  Equipment,
  EquipmentImage,
  EquipmentOptions,
  EquipmentDetail,
  EquipmentQuery,
  Invoice,
  InvoiceDetail,
  InvoiceQuery,
  InvoiceSummary,
  InventoryStock,
  Paginated,
  Payment,
  Project,
  ProjectDetail,
  ProjectQuery,
  Quotation,
  QuotationQuery,
  Rental,
  RentalAvailability,
  RentalContract,
  RentalContractQuery,
  RentalQuery,
  RevenueMonth,
  StockMove,
  UpcomingJob,
  User,
  Warehouse,
} from "~/types/api";

/**
 * Typed client for the RentFlow NestJS API.
 *
 * Every call goes through the Nuxt server proxy (`/api/proxy/<path>`), which
 * forwards the HttpOnly session cookie to the API. The browser never talks to
 * the API directly and never sees the session token.
 */
export const useApi = () => {
  const request = <T>(path: string, opts: Record<string, unknown> = {}): Promise<T> =>
    $fetch<T>(`/api/proxy/${path.replace(/^\/+/, "")}`, opts as never);

  return {
    // ── Dashboard ──────────────────────────────────────────────
    dashboardStats: () => request<DashboardStats>("dashboard/stats"),
    revenueTrend: () => request<RevenueMonth[]>("dashboard/revenue-trend"),
    dashboardUpcoming: () => request<UpcomingJob[]>("dashboard/upcoming"),

    // ── Projects ───────────────────────────────────────────────
    projects: (params?: ProjectQuery) =>
      request<Paginated<Project>>("projects", { params }),
    project: (id: string) => request<ProjectDetail>(`projects/${id}`),
    createProject: (body: Record<string, unknown>) =>
      request<Project>("projects", { method: "POST", body }),
    updateProject: (id: string, body: Record<string, unknown>) =>
      request<Project>(`projects/${id}`, { method: "PATCH", body }),
    deleteProject: (id: string) =>
      request<void>(`projects/${id}`, { method: "DELETE" }),

    // ── Equipment (catalog) ────────────────────────────────────
    equipment: (params?: EquipmentQuery) =>
      request<Paginated<Equipment>>("equipment", { params }),
    equipmentOptions: () =>
      request<EquipmentOptions>("equipment/options"),
    equipmentDetail: (id: string) =>
      request<EquipmentDetail>(`equipment/${id}`),
    createEquipment: (body: Record<string, unknown>) =>
      request<Equipment>("equipment", { method: "POST", body }),
    updateEquipment: (id: string, body: Record<string, unknown>) =>
      request<Equipment>(`equipment/${id}`, { method: "PATCH", body }),
    deleteEquipment: (id: string) =>
      request<void>(`equipment/${id}`, { method: "DELETE" }),
    /** Saves a product with all its conditions and photos at once; `rootId` is set when editing. */
    saveProduct: (rootId: string | undefined, body: FormData) =>
      request<{ id: string }>(rootId ? `equipment/products/${rootId}` : "equipment/products", { method: rootId ? "PUT" : "POST", body }),
    uploadEquipmentImage: (id: string, file: File) => {
      const body = new FormData();
      body.append("file", file);
      return request<EquipmentImage>(`equipment/${id}/images`, { method: "POST", body });
    },
    setEquipmentCover: (id: string, imageId: string) =>
      request<EquipmentImage[]>(`equipment/${id}/images/${imageId}/cover`, { method: "PATCH" }),
    deleteEquipmentImage: (id: string, imageId: string) =>
      request<{ id: string }>(`equipment/${id}/images/${imageId}`, { method: "DELETE" }),

    // ── Inventory ──────────────────────────────────────────────
    inventoryStock: (warehouseId?: string) =>
      request<InventoryStock>("inventory/stock", {
        params: warehouseId ? { warehouseId } : undefined,
      }),
    inventoryMoves: (params?: { page?: number; pageSize?: number }) =>
      request<Paginated<StockMove>>("inventory/moves", { params }),
    createStockMove: (body: Record<string, unknown>) =>
      request<StockMove>("inventory/moves", { method: "POST", body }),
    warehouses: () => request<Warehouse[]>("inventory/warehouses"),

    // ── Invoices ───────────────────────────────────────────────
    invoices: (params?: InvoiceQuery) =>
      request<Paginated<Invoice>>("invoices", { params }),
    invoiceSummary: () => request<InvoiceSummary>("invoices/summary"),
    invoice: (id: string) => request<InvoiceDetail>(`invoices/${id}`),
    createInvoice: (body: Record<string, unknown>) =>
      request<Invoice>("invoices", { method: "POST", body }),
    updateInvoice: (id: string, body: Record<string, unknown>) =>
      request<Invoice>(`invoices/${id}`, { method: "PATCH", body }),
    addPayment: (id: string, body: Record<string, unknown>) =>
      request<Payment>(`invoices/${id}/payments`, { method: "POST", body }),

    // ── Customers (backend module pending) ─────────────────────
    customers: (params?: CustomerQuery) =>
      request<Paginated<Customer>>("customers", { params }),
    customer: (id: string) => request<Customer>(`customers/${id}`),
    createCustomer: (body: Record<string, unknown>) =>
      request<Customer>("customers", { method: "POST", body }),
    updateCustomer: (id: string, body: Record<string, unknown>) =>
      request<Customer>(`customers/${id}`, { method: "PATCH", body }),
    deleteCustomer: (id: string) =>
      request<void>(`customers/${id}`, { method: "DELETE" }),

    // ── Rentals (bookings) ─────────────────────────────────────
    rentals: (params?: RentalQuery) =>
      request<Paginated<Rental>>("rentals", { params }),
    rental: (id: string) => request<Rental>(`rentals/${id}`),
    rentalAvailability: (params: {
      equipmentId: string;
      startDate: string;
      endDate: string;
    }) => request<RentalAvailability>("rentals/availability", { params }),
    createRental: (body: Record<string, unknown>) =>
      request<Rental>("rentals", { method: "POST", body }),
    checkoutRental: (id: string, body: Record<string, unknown>) =>
      request<Rental>(`rentals/${id}/checkout`, { method: "POST", body }),
    returnRental: (id: string, body: Record<string, unknown>) =>
      request<Rental>(`rentals/${id}/return`, { method: "POST", body }),
    cancelRental: (id: string) =>
      request<Rental>(`rentals/${id}/cancel`, { method: "POST" }),

    // ── Quotations ─────────────────────────────────────────────
    quotations: (params?: QuotationQuery) =>
      request<Paginated<Quotation>>("rentals/quotations", { params }),
    quotation: (id: string) => request<Quotation>(`rentals/quotations/${id}`),
    createQuotation: (body: Record<string, unknown>) =>
      request<Quotation>("rentals/quotations", { method: "POST", body }),
    updateQuotation: (id: string, body: Record<string, unknown>) =>
      request<Quotation>(`rentals/quotations/${id}`, { method: "PATCH", body }),

    // ── Contracts ──────────────────────────────────────────────
    contracts: (params?: RentalContractQuery) =>
      request<Paginated<RentalContract>>("rentals/contracts", { params }),
    contract: (id: string) =>
      request<RentalContract>(`rentals/contracts/${id}`),
    createContract: (body: Record<string, unknown>) =>
      request<RentalContract>("rentals/contracts", { method: "POST", body }),
    updateContract: (id: string, body: Record<string, unknown>) =>
      request<RentalContract>(`rentals/contracts/${id}`, { method: "PATCH", body }),

    // ── Users (OWNER only — full user management) ──────────────
    users: () => request<User[]>("users"),
    user: (id: string) => request<User>(`users/${id}`),
    createUser: (body: Record<string, unknown>) =>
      request<User>("users", { method: "POST", body }),
    updateUser: (id: string, body: Record<string, unknown>) =>
      request<User>(`users/${id}`, { method: "PATCH", body }),
  };
};