/** Runs one request at a time and reports how it went. */
export const useAction = () => {
  const toast = useToast();
  const busy = ref("");
  const run = async (name: string, work: () => Promise<unknown>, done?: string): Promise<boolean> => {
    if (busy.value) return false;
    busy.value = name;
    try {
      await work();
      if (done) toast.add({ title: done, color: "success", icon: "solar:check-circle-linear" });
      return true;
    } catch (cause) {
      toast.add({ title: apiError(cause), color: "error", icon: "solar:danger-triangle-linear" });
      return false;
    } finally {
      busy.value = "";
    }
  };
  return { busy, run };
};
