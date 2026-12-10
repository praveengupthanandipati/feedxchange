import { useGetAllOpenAndPendingContractsQuery } from "./contractsApi";

/**
 * The open contracts that can take trucks: GetAllOpenAndPendingContracts (Pending, Open and Partially Dispatched contracts).
 * It used to be topped up from GetAllContracts because the procedure left out Partially Dispatched contracts; the procedure
 * now returns them (OpenAndPendingIncludesPartiallyDispatched_2026-12-09.sql), so this is the API list as it is.
 * Kept as a hook with the same result shape, so the screens that use it do not change.
 */
export function useOpenAndPendingContracts(_arg?: void, options: { skip?: boolean } = {}) {
  const list = useGetAllOpenAndPendingContractsQuery(undefined, options);

  return {
    data: list.data,
    isLoading: list.isLoading,
    isFetching: list.isFetching,
    isError: list.isError,
    refetch: () => {
      void list.refetch();
    },
  };
}
