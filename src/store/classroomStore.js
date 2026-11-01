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
      set({ loading: false, error: error.message || 'No se pudieron cargar los estudiantes.' });
    }
  },
  addStudent: async (studentInput) => {
    const student = await classroomService.addStudent(studentInput);
    set((state) => ({ students: [...state.students, student].sort((a, b) => a.name.localeCompare(b.name)) }));
  },
  updateStudent: async (id, studentInput) => {
    const updated = await classroomService.updateStudent(id, studentInput);
    set((state) => ({
      students: state.students.map((student) => student.id === id ? updated : student)
        .sort((a, b) => a.name.localeCompare(b.name))
    }));
    return updated;
  },
  addStudents: async (names) => {
    const added = await classroomService.addStudents(names);
    set((state) => ({
      students: [...state.students, ...added].sort((a, b) => a.name.localeCompare(b.name))
    }));
    return added.length;
  },
  importStudents: async (records) => {
    const response = await classroomService.importStudents(records);
    const result = Array.isArray(response)
      ? { added: response, updated: [] }
      : response;
    if (!Array.isArray(result?.added) || !Array.isArray(result?.updated)) {
      throw new Error('La respuesta de importación no tiene un formato válido. Cierra y vuelve a abrir la aplicación para actualizarla.');
    }
    set((state) => {
      const imported = new Map(state.students.map((student) => [student.id, student]));
      for (const student of [...result.added, ...result.updated]) imported.set(student.id, student);
      return { students: [...imported.values()].sort((a, b) => a.name.localeCompare(b.name)) };
    });
    return { added: result.added.length, updated: result.updated.length };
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
