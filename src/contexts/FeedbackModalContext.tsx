import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { FeedbackModal } from '../components/FeedbackModal';
import { isValidFeedbackCategory, type FeedbackCategory } from '../utils/feedback';

interface FeedbackModalContextValue {
  isOpen: boolean;
  openFeedbackModal: (category?: FeedbackCategory) => void;
  closeFeedbackModal: () => void;
}

const FeedbackModalContext = createContext<FeedbackModalContextValue>({
  isOpen: false,
  openFeedbackModal: () => {},
  closeFeedbackModal: () => {},
});

export function FeedbackModalProvider({ children }: { children: ReactNode }) {
  const { search } = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [initialCategory, setInitialCategory] = useState<FeedbackCategory>('bug_report');

  const openFeedbackModal = useCallback((category: FeedbackCategory = 'bug_report') => {
    setInitialCategory(category);
    setIsOpen(true);
  }, []);

  const closeFeedbackModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Allow direct links like /?feedback=bug_report or /?feedback=feature_request
  useEffect(() => {
    const params = new URLSearchParams(search);
    const param = params.get('feedback');
    if (!param) return;
    if (isValidFeedbackCategory(param)) {
      openFeedbackModal(param);
    } else if (param === '1' || param === 'true' || param === 'open') {
      openFeedbackModal('bug_report');
    }
  }, [search, openFeedbackModal]);

  return (
    <FeedbackModalContext.Provider value={{ isOpen, openFeedbackModal, closeFeedbackModal }}>
      {children}
      <FeedbackModal
        open={isOpen}
        initialCategory={initialCategory}
        onClose={closeFeedbackModal}
      />
    </FeedbackModalContext.Provider>
  );
}

export function useFeedbackModal() {
  return useContext(FeedbackModalContext);
}
