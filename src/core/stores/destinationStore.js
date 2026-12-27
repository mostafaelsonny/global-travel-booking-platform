import { create } from 'zustand';
import { firestoreService } from '../firebase/firestore';
import { countriesApi } from '../api/countriesApi';
import { filterAndSortTours } from '../utils/search';

export const useDestinationStore = create((set, get) => ({
  // Real-time Firestore collections
  tours: [],
  featuredTours: [],
  reviews: [],
  toursLoading: true,
  toursError: null,

  // Real REST Countries global dataset
  countries: [],
  countriesLoading: false,
  countriesError: null,

  _unsubTours: null,
  _unsubReviews: null,

  subscribeToTours: () => {
    if (get()._unsubTours) return get()._unsubTours;
    set({ toursLoading: true, toursError: null });

    const unsub = firestoreService.onSnapshot(
      'tours',
      (data) => {
        const featured = data.filter((t) => t.featured);
        set({
          tours: data,
          featuredTours: featured.length > 0 ? featured : data.slice(0, 6),
          toursLoading: false,
          toursError: null,
        });
      },
      (err) => {
        set({ toursLoading: false, toursError: err?.message || 'Failed to load tours' });
      }
    );

    set({ _unsubTours: unsub });
    return unsub;
  },

  subscribeToReviews: () => {
    if (get()._unsubReviews) return get()._unsubReviews;

    const unsub = firestoreService.onSnapshot(
      'reviews',
      (data) => {
        const sorted = [...data].sort((a, b) => {
          const ta = a.createdAt?.seconds || 0;
          const tb = b.createdAt?.seconds || 0;
          return tb - ta;
        });
        set({ reviews: sorted });
      },
      () => {
        // Silently degrade if reviews collection has no docs or restricted
      }
    );

    set({ _unsubReviews: unsub });
    return unsub;
  },

  fetchCountries: async () => {
    if (get().countries.length > 0 || get().countriesLoading) return;
    set({ countriesLoading: true, countriesError: null });
    try {
      const data = await countriesApi.getAllCountries();
      set({ countries: data, countriesLoading: false });
    } catch (err) {
      set({
        countriesLoading: false,
        countriesError: err?.message || 'Failed to fetch live country data',
      });
    }
  },

  getTourById: async (id) => {
    const cached = get().tours.find((t) => t.id === id);
    if (cached) return cached;
    return await firestoreService.getById('tours', id);
  },

  searchTours: (filters) => {
    return filterAndSortTours(get().tours, filters);
  },

  cleanup: () => {
    const { _unsubTours, _unsubReviews } = get();
    if (_unsubTours) _unsubTours();
    if (_unsubReviews) _unsubReviews();
    set({ _unsubTours: null, _unsubReviews: null });
  },
}));
