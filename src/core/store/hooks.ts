import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "./store";

/** `useDispatch` that knows the store's thunks (RTK Query `initiate`, `util.*`), so results are typed. Use instead of plain `useDispatch`. */
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();

/** `useSelector` typed with the store's state. */
export const useAppSelector = useSelector.withTypes<RootState>();
