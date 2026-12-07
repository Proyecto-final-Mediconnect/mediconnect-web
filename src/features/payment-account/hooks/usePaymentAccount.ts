import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isClientError } from '../../../shared/api/apiError';
import {
  getMyPaymentAccount,
  startPaymentAccountLink,
  unlinkPaymentAccount,
} from '../api/paymentAccountApi';

const KEY = ['payment-account', 'me'] as const;

export function useMyPaymentAccount() {
  return useQuery({
    queryKey: KEY,
    queryFn: getMyPaymentAccount,
    retry: (failureCount, error: Error) => !isClientError(error) && failureCount < 1,
  });
}

/** Pide la URL y lleva al profesional a MercadoPago. Vuelve a `/profesional/cobros`. */
export function useStartPaymentAccountLink() {
  return useMutation({
    mutationFn: startPaymentAccountLink,
    onSuccess: (url) => window.location.assign(url),
  });
}

export function useUnlinkPaymentAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: unlinkPaymentAccount,
    onSuccess: (view) => queryClient.setQueryData(KEY, view),
  });
}
