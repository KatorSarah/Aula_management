import { create } from 'zustand';
import { classroomService } from '../services/classroom.js';

export const useClassroomStore = create((set) => ({
  students: [],
  loading: false,
  error: '',
  loadStudents: async () => {
    set({ loading: true, error: '' });
    try {
      const students = await classroomService.listStudents();
      set({ students, loading: false });
    } catch (error) {
      set({ loading: false, error: error.message || 'Unable to load students.' });
    }
  },
  addStudent: async (studentInput) => {
    const student = await classroomService.addStudent(studentInput);
    set((state) => ({ students: [...state.students, student].sort((a, b) => a.name.localeCompare(b.name)) }));
  },
  addStudents: async (names) => {
    const added = await classroomService.addStudents(names);
    set((state) => ({
      students: [...state.students, ...added].sort((a, b) => a.name.localeCompare(b.name))
    }));
    return added.length;
  },
  importStudents: async (records) => {
    const added = await classroomService.importStudents(records);
    set((state) => ({
      students: [...state.students, ...added].sort((a, b) => a.name.localeCompare(b.name))
    }));
    return added.length;
  },
  clearStudents: async () => {
    const result = await classroomService.clearStudents();
    set({ students: [] });
    return result.removed;
  },
  removeStudent: async (id) => {
    await classroomService.removeStudent(id);
    set((state) => ({ students: state.students.filter((student) => student.id !== id) }));
  }
}));
