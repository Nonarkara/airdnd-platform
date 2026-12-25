import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

/**
 * The open photo lives in the address (?photo=3), so Back closes it and a link
 * to it can be shared. Returns [index or null, open(index or null)].
 */
export function usePhoto(count) {
  const n = Number(useSearchParams()[0].get('photo'));
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const index = Number.isInteger(n) && n >= 1 && n <= count ? n - 1 : null;
  const open = (next) => {
    if (next != null) navigate(`${pathname}?photo=${next + 1}`, { replace: index != null, state: { ...state, opened: index == null || Boolean(state?.opened) } });
    else if (state?.opened) navigate(-1);
    else navigate(pathname, { replace: true });
  };
  return [index, open];
}
