import React, { useState, useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TextInput, 
  Pressable, 
  ActivityIndicator, 
  Alert, 
  KeyboardAvoidingView, 
  Platform, 
  Modal, 
  SafeAreaView,
  Dimensions
} from 'react-native';
import { useQuery } from '@apollo/client/react';
import { apolloClient } from '../../../core/config/apollo';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as SecureStore from 'expo-secure-store';
import { Colors, Spacing, FontSize, BorderRadius, Shadows } from '../../../core/config/theme';
import { 
  OBTENER_CANDIDATO, 
  LISTAR_HABILIDADES, 
  LISTAR_CANDIDATO_HABILIDADES 
} from '../../../data/datasources/graphql/queries';
import { 
  ACTUALIZAR_CANDIDATO, 
  READ_CV_FROM_IMAGE, 
  CREAR_HABILIDAD, 
  CREAR_CANDIDATO_HABILIDAD, 
  ELIMINAR_CANDIDATO_HABILIDAD 
} from '../../../data/datasources/graphql/mutations';
import { useAuth } from '../../../core/context/AuthContext';

export default function ProfileScreen() {
  const { user } = useAuth();
  const client = apolloClient;
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

  // Queries
  const { data, loading, error, refetch } = useQuery<any>(OBTENER_CANDIDATO, {
    variables: { id: user?.id },
    context: { clientName: 'springboot' },
    skip: !user?.id
  });

  const { data: dataSkills, refetch: refetchSkills } = useQuery<any>(LISTAR_CANDIDATO_HABILIDADES, {
    context: { clientName: 'springboot' }
  });

  // State del perfil
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [email, setEmail] = useState('');
  const [sueldoEsperado, setSueldoEsperado] = useState('');
  const [modalidadPreferida, setModalidadPreferida] = useState('');
  const [nivelEducativo, setNivelEducativo] = useState('');
  const [nacionalidad, setNacionalidad] = useState('');

  // State de Habilidades
  const [habilidades, setHabilidades] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState('');
  const [isSavingSkills, setIsSavingSkills] = useState(false);

  // States de control de cámara y escaneo
  const [showCamera, setShowCamera] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [aiDetectedNotification, setAiDetectedNotification] = useState(false);
  const [aiDetectedSkillsNotification, setAiDetectedSkillsNotification] = useState(false);

  // Cargar datos del perfil de Spring Boot
  useEffect(() => {
    if (data?.obtenerCandidato) {
      const c = data.obtenerCandidato;
      setNombre(c.nombre || '');
      setApellido(c.apellido || '');
      setEmail(c.email || '');
      setSueldoEsperado(c.sueldo_esperado ? String(c.sueldo_esperado) : '');
      setModalidadPreferida(c.modalidad_preferida || '');
      setNivelEducativo(c.nivel_educativo || '');
      setNacionalidad(c.nacionalidad || '');
    }
  }, [data]);

  // Cargar habilidades del candidato desde la base de datos
  useEffect(() => {
    if (dataSkills?.listarCandidatoHabilidades && user?.id) {
      const mySkills = dataSkills.listarCandidatoHabilidades.filter(
        (ch: any) => ch.candidato?.id === user.id
      );
      const skillNames = mySkills.map((ch: any) => ch.habilidad?.nombre).filter(Boolean);
      setHabilidades(skillNames);
    }
  }, [dataSkills, user]);

  // Función para abrir la cámara solicitando permisos
  const handleOpenScanner = async () => {
    if (!cameraPermission?.granted) {
      const permissionResult = await requestCameraPermission();
      if (!permissionResult.granted) {
        Alert.alert(
          'Permiso Denegado', 
          'Se requiere acceso a la cámara para poder tomar una foto de la hoja de vida.'
        );
        return;
      }
    }
    setShowCamera(true);
  };

  // Capturar foto y enviar a FastAPI
  const captureAndExtract = async () => {
    if (!cameraRef.current || isCapturing) return;
    try {
      setIsCapturing(true);
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        base64: true,
        skipProcessing: false
      });

      setIsCapturing(false);
      setShowCamera(false);

      if (photo?.base64) {
        setIsExtracting(true);
        const token = await SecureStore.getItemAsync('auth_token');

        if (!token) {
          Alert.alert('Error', 'Sesión no válida. Inicia sesión de nuevo.');
          setIsExtracting(false);
          return;
        }

        // Llamar a FastAPI pasando el Base64 y el token JWT
        const base64Data = `data:image/jpeg;base64,${photo.base64}`;
        
        const { data: extractionData } = await client.mutate({
          mutation: READ_CV_FROM_IMAGE,
          variables: {
            imageBase64: base64Data,
            token: token
          }
        });

        setIsExtracting(false);

        const result = extractionData?.readCvFromImage;
        if (result && result.success) {
          // Autocompletar estados de Datos Personales
          if (result.nombre) setNombre(result.nombre);
          if (result.apellido) setApellido(result.apellido);
          if (result.email) setEmail(result.email);
          if (result.sueldoEsperado) setSueldoEsperado(String(result.sueldoEsperado));
          if (result.modalidadPreferida) setModalidadPreferida(result.modalidadPreferida);
          if (result.nivelEducativo) setNivelEducativo(result.nivelEducativo);
          if (result.nacionalidad) setNacionalidad(result.nacionalidad);

          // Autocompletar habilidades detectadas
          if (result.habilidades && Array.isArray(result.habilidades)) {
            setHabilidades(result.habilidades);
            setAiDetectedSkillsNotification(true);
          }

          setAiDetectedNotification(true);
          Alert.alert('Escaneo Exitoso', 'La IA ha extraído los datos de tu hoja de vida. Revisa y edita los campos antes de guardar.');
        } else {
          Alert.alert('Error en extracción', result?.message || 'No se pudieron extraer datos del CV.');
        }
      } else {
        Alert.alert('Error', 'No se pudo obtener la captura de la cámara.');
      }
    } catch (err: any) {
      console.error(err);
      setIsCapturing(false);
      setIsExtracting(false);
      Alert.alert('Error', `Error al procesar la imagen: ${err?.message || err}`);
    }
  };

  // Guardar Tarjeta 1: Datos Personales
  const handleSaveProfile = async () => {
    setIsSavingProfile(true);
    try {
      await client.mutate({
        mutation: ACTUALIZAR_CANDIDATO,
        variables: {
          id: user?.id,
          nombre,
          apellido,
          email,
          sueldoEsperado: parseFloat(sueldoEsperado) || 0.0,
          modalidadPreferida,
          nivelEducativo,
          nacionalidad,
          estado: 'Activo'
        },
        context: { clientName: 'springboot' }
      });
      setAiDetectedNotification(false);
      Alert.alert('Éxito', 'Datos personales guardados correctamente.');
      refetch();
    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', 'No se pudieron guardar los datos personales.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Guardar Tarjeta 2: Habilidades (Lógica de sincronización maestra y relación)
  const handleSaveSkills = async () => {
    setIsSavingSkills(true);
    try {
      // 1. Obtener la lista maestra de habilidades del sistema
      const { data: dataMaster } = await client.query({
        query: LISTAR_HABILIDADES,
        context: { clientName: 'springboot' },
        fetchPolicy: 'network-only'
      });
      const masterSkills = dataMaster?.listarHabilidades || [];

      // 2. Asegurarse de que cada habilidad local exista en la tabla maestra, sino crearla
      const skillIdsMap: Record<string, string> = {}; // nombre en minúscula -> id
      
      for (const skillName of habilidades) {
        const cleanName = skillName.trim();
        if (!cleanName) continue;

        const existing = masterSkills.find(
          (h: any) => h.nombre?.toLowerCase().trim() === cleanName.toLowerCase()
        );

        if (existing) {
          skillIdsMap[cleanName.toLowerCase()] = existing.id;
        } else {
          const { data: newSkillData } = await client.mutate({
            mutation: CREAR_HABILIDAD,
            variables: { nombre: cleanName },
            context: { clientName: 'springboot' }
          });
          if (newSkillData?.crearHabilidad?.id) {
            skillIdsMap[cleanName.toLowerCase()] = newSkillData.crearHabilidad.id;
          }
        }
      }

      // 3. Obtener relaciones actuales candidato_habilidad
      const { data: dataRel } = await client.query({
        query: LISTAR_CANDIDATO_HABILIDADES,
        context: { clientName: 'springboot' },
        fetchPolicy: 'network-only'
      });
      const allRelations = dataRel?.listarCandidatoHabilidades || [];
      const myCurrentRelations = allRelations.filter(
        (ch: any) => ch.candidato?.id === user?.id
      );

      // 4. Eliminar relaciones que ya no existen en la lista local de habilidades
      const localSkillsLower = habilidades.map(h => h.toLowerCase().trim());
      for (const rel of myCurrentRelations) {
        const relSkillNameLower = rel.habilidad?.nombre?.toLowerCase().trim();
        if (!localSkillsLower.includes(relSkillNameLower)) {
          await client.mutate({
            mutation: ELIMINAR_CANDIDATO_HABILIDAD,
            variables: { id: rel.id },
            context: { clientName: 'springboot' }
          });
        }
      }

      // 5. Crear relaciones nuevas para habilidades locales que el candidato no tenga asociadas
      const serverSkillsLower = myCurrentRelations.map(rel => rel.habilidad?.nombre?.toLowerCase().trim());
      for (const skillName of habilidades) {
        const cleanName = skillName.trim();
        if (!cleanName) continue;

        if (!serverSkillsLower.includes(cleanName.toLowerCase())) {
          const skillId = skillIdsMap[cleanName.toLowerCase()];
          if (skillId) {
            await client.mutate({
              mutation: CREAR_CANDIDATO_HABILIDAD,
              variables: { candidatoId: user?.id, habilidadId: skillId },
              context: { clientName: 'springboot' }
            });
          }
        }
      }

      setAiDetectedSkillsNotification(false);
      Alert.alert('Éxito', 'Habilidades actualizadas y sincronizadas en la base de datos.');
      refetchSkills();
    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', 'No se pudieron guardar las habilidades.');
    } finally {
      setIsSavingSkills(false);
    }
  };

  // Agregar habilidad localmente
  const addSkillLocal = () => {
    const clean = newSkill.trim();
    if (!clean) return;
    if (habilidades.some(h => h.toLowerCase() === clean.toLowerCase())) {
      Alert.alert('Información', 'Esta habilidad ya está en tu lista.');
      return;
    }
    setHabilidades([...habilidades, clean]);
    setNewSkill('');
  };

  // Eliminar habilidad localmente
  const removeSkillLocal = (indexToRemove: number) => {
    setHabilidades(habilidades.filter((_, idx) => idx !== indexToRemove));
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (error) {
    console.log("GraphQL Error in Profile:", JSON.stringify(error, null, 2));
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Error al cargar el perfil</Text>
        <Pressable onPress={() => refetch()} style={styles.retryBtn}>
          <Text style={styles.retryText}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined} 
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        
        {/* CV Scanner Button Section */}
        <View style={styles.scannerHeaderCard}>
          <View style={styles.scannerCardInfo}>
            <Ionicons name="sparkles" size={28} color="#E2E8F0" />
            <View style={styles.scannerTextContainer}>
              <Text style={styles.scannerCardTitle}>Asistente de IA</Text>
              <Text style={styles.scannerCardDesc}>Escanea una foto de tu CV impreso o en papel para autocompletar tu perfil con un toque de IA.</Text>
            </View>
          </View>
          <Pressable 
            style={({ pressed }) => [styles.scanBtn, pressed && styles.scanBtnPressed]}
            onPress={handleOpenScanner}
          >
            <Ionicons name="camera" size={20} color={Colors.textWhite} style={{ marginRight: Spacing.xs }} />
            <Text style={styles.scanBtnText}>Escanear CV</Text>
          </Pressable>
        </View>

        {/* Tarjeta 1: Datos Personales */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="person-outline" size={22} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Datos Personales</Text>
          </View>

          {aiDetectedNotification && (
            <View style={styles.aiNotification}>
              <Ionicons name="sparkles" size={16} color={Colors.primary} />
              <Text style={styles.aiNotificationText}>IA rellenó los datos de la hoja de vida. ¿Deseas guardarlos?</Text>
            </View>
          )}
          
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Nombre</Text>
            <TextInput style={styles.input} value={nombre} onChangeText={setNombre} />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Apellido</Text>
            <TextInput style={styles.input} value={apellido} onChangeText={setApellido} />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email (No editable)</Text>
            <TextInput style={[styles.input, { backgroundColor: '#E2E8F0', color: '#64748B' }]} value={email} editable={false} />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Nacionalidad</Text>
            <TextInput style={styles.input} value={nacionalidad} onChangeText={setNacionalidad} placeholder="Ej. Boliviano" />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Sueldo Esperado (USD)</Text>
            <TextInput style={styles.input} value={sueldoEsperado} onChangeText={setSueldoEsperado} keyboardType="numeric" placeholder="Ej. 1500" />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Modalidad Preferida</Text>
            <TextInput style={styles.input} value={modalidadPreferida} onChangeText={setModalidadPreferida} placeholder="Remoto, Híbrido, Presencial" />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Nivel Educativo</Text>
            <TextInput style={styles.input} value={nivelEducativo} onChangeText={setNivelEducativo} placeholder="Ej. Licenciatura, Maestría" />
          </View>

          <Pressable 
            style={({ pressed }) => [styles.saveBtn, pressed && styles.saveBtnPressed, isSavingProfile && styles.btnDisabled]}
            onPress={handleSaveProfile}
            disabled={isSavingProfile}
          >
            {isSavingProfile ? (
              <ActivityIndicator color={Colors.textWhite} />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={20} color={Colors.textWhite} style={{ marginRight: Spacing.xs }} />
                <Text style={styles.saveText}>Guardar Datos Personales</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Tarjeta 2: Habilidades */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="code-working-outline" size={22} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Habilidades</Text>
          </View>

          {aiDetectedSkillsNotification && (
            <View style={styles.aiNotification}>
              <Ionicons name="sparkles" size={16} color={Colors.primary} />
              <Text style={styles.aiNotificationText}>IA identificó habilidades. ¿Deseas guardarlas o editarlas?</Text>
            </View>
          )}

          <Text style={styles.habilidadesInstructions}>
            Agrega o elimina destrezas técnicas identificadas en tu CV. No olvides guardar los cambios.
          </Text>

          {/* Inline Skill Input */}
          <View style={styles.addSkillRow}>
            <TextInput 
              style={styles.addSkillInput} 
              value={newSkill} 
              onChangeText={setNewSkill}
              placeholder="Nueva habilidad (ej. React Native)"
              onSubmitEditing={addSkillLocal}
            />
            <Pressable style={styles.addSkillBtn} onPress={addSkillLocal}>
              <Ionicons name="add" size={24} color={Colors.textWhite} />
            </Pressable>
          </View>

          {/* Chips list */}
          <View style={styles.chipsContainer}>
            {habilidades.length === 0 ? (
              <Text style={styles.noSkillsText}>Sin habilidades asignadas aún.</Text>
            ) : (
              habilidades.map((skill, index) => (
                <View key={index} style={styles.chip}>
                  <Text style={styles.chipText}>{skill}</Text>
                  <Pressable onPress={() => removeSkillLocal(index)} style={styles.chipRemoveBtn}>
                    <Ionicons name="close-circle" size={16} color={Colors.primary} />
                  </Pressable>
                </View>
              ))
            )}
          </View>

          <Pressable 
            style={({ pressed }) => [styles.saveSkillsBtn, pressed && styles.saveBtnPressed, isSavingSkills && styles.btnDisabled]}
            onPress={handleSaveSkills}
            disabled={isSavingSkills}
          >
            {isSavingSkills ? (
              <ActivityIndicator color={Colors.textWhite} />
            ) : (
              <>
                <Ionicons name="save-outline" size={20} color={Colors.textWhite} style={{ marginRight: Spacing.xs }} />
                <Text style={styles.saveText}>Guardar Habilidades</Text>
              </>
            )}
          </Pressable>
        </View>

      </ScrollView>

      {/* Modal Visor de Cámara */}
      <Modal visible={showCamera} animationType="slide" transparent={false}>
        <SafeAreaView style={styles.cameraContainer}>
          <View style={styles.cameraHeader}>
            <Pressable style={styles.closeCameraButton} onPress={() => setShowCamera(false)} disabled={isCapturing}>
              <Ionicons name="close" size={28} color="#FFF" />
            </Pressable>
            <Text style={styles.cameraTitle}>Escaneo de CV</Text>
            <View style={{ width: 40 }} />
          </View>

          <CameraView
            ref={cameraRef}
            style={styles.camera}
            facing="back"
            mode="picture"
          />

          {/* Guía rectangular del documento */}
          <View style={styles.cameraOverlay} pointerEvents="none">
            <View style={styles.documentGuide} />
            <Text style={styles.guideText}>Encuadra tu hoja de vida dentro del marco</Text>
          </View>

          <View style={styles.cameraFooter}>
            <Pressable
              style={styles.recordButton}
              onPress={captureAndExtract}
              disabled={isCapturing}
            >
              <View style={styles.recordInner} />
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal de Carga de IA */}
      <Modal visible={isExtracting} transparent animationType="fade">
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingOverlayText}>Procesando currículum con Inteligencia Artificial...</Text>
            <Text style={styles.loadingOverlaySubtext}>Extrayendo datos de la imagen Base64</Text>
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

const { width: WINDOW_WIDTH, height: WINDOW_HEIGHT } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  scroll: {
    padding: Spacing.xl,
    paddingBottom: Spacing.xxxl,
  },
  scannerHeaderCard: {
    backgroundColor: '#1E293B', // Dark charcoal/slate
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: '#334155',
    ...Shadows.md,
  },
  scannerCardInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  scannerTextContainer: {
    flex: 1,
    marginLeft: Spacing.sm,
  },
  scannerCardTitle: {
    fontSize: FontSize.lg,
    fontWeight: 'bold',
    color: '#F8FAFC',
  },
  scannerCardDesc: {
    fontSize: FontSize.xs,
    color: '#94A3B8',
    marginTop: 2,
    lineHeight: 16,
  },
  scanBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    ...Shadows.button,
  },
  scanBtnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  scanBtnText: {
    color: Colors.textWhite,
    fontSize: FontSize.md,
    fontWeight: 'bold',
  },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Shadows.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginLeft: Spacing.xs,
  },
  aiNotification: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryFaded,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary + '25',
  },
  aiNotificationText: {
    fontSize: FontSize.xs,
    color: Colors.primary,
    marginLeft: Spacing.xs,
    fontWeight: '600',
    flex: 1,
  },
  inputGroup: {
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: 4,
    fontWeight: '500',
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    backgroundColor: '#F8FAFC',
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
    ...Shadows.button,
  },
  saveBtnPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  saveText: {
    color: Colors.textWhite,
    fontSize: FontSize.md,
    fontWeight: 'bold',
  },
  errorText: {
    color: Colors.error,
    marginBottom: Spacing.md,
  },
  retryBtn: {
    padding: Spacing.sm,
    backgroundColor: Colors.primaryFaded,
    borderRadius: BorderRadius.sm,
  },
  retryText: {
    color: Colors.primary,
  },
  habilidadesInstructions: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
    lineHeight: 18,
  },
  addSkillRow: {
    flexDirection: 'row',
    marginBottom: Spacing.md,
  },
  addSkillInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: FontSize.md,
    backgroundColor: '#F8FAFC',
    marginRight: Spacing.sm,
  },
  addSkillBtn: {
    width: 48,
    height: 48,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.sm,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: Spacing.lg,
    minHeight: 50,
  },
  noSkillsText: {
    fontSize: FontSize.sm,
    color: Colors.textTertiary,
    fontStyle: 'italic',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryFaded,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    marginRight: Spacing.sm,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.primary + '20',
  },
  chipText: {
    fontSize: FontSize.sm,
    color: Colors.primary,
    fontWeight: '600',
  },
  chipRemoveBtn: {
    marginLeft: 6,
  },
  saveSkillsBtn: {
    backgroundColor: '#10B981', // Emerald Green for skills
    flexDirection: 'row',
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.button,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  // Camera Modal Styles
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.xl,
    paddingTop: Spacing.xl + (Platform.OS === 'ios' ? 20 : 0),
    position: 'absolute',
    top: 0,
    width: '100%',
    zIndex: 20,
  },
  closeCameraButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraTitle: {
    color: '#FFF',
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  camera: {
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    position: 'absolute',
    top: 0,
    left: 0,
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    zIndex: 10,
  },
  documentGuide: {
    width: '92%',
    height: '76%',
    borderWidth: 2.5,
    borderColor: Colors.primary,
    borderRadius: BorderRadius.lg,
    backgroundColor: 'transparent',
  },
  guideText: {
    color: '#FFF',
    fontSize: FontSize.sm,
    fontWeight: '600',
    marginTop: Spacing.md,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  cameraFooter: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    padding: Spacing.xl,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    zIndex: 20,
  },
  recordButton: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primary,
  },
  // Loading overlay
  loadingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    width: '80%',
    ...Shadows.lg,
  },
  loadingOverlayText: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    marginTop: Spacing.md,
  },
  loadingOverlaySubtext: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  }
});
