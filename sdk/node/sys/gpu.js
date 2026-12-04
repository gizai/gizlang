// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of the GPU sys module (sdk/sys/gpu.giz). Not on node: EGL and OpenGL ES are C libraries, and node:* has
// no equivalent.

import { stub } from "./handles.js";

export const {
    eglGetPlatformDisplay, eglGetDisplay, eglInitialize, eglTerminate, eglBindAPI, eglChooseConfig, eglCreateContext,
    eglDestroyContext, eglMakeCurrent, eglGetError, eglGetProcAddress, eglCreateImage, eglDestroyImage,
    glActiveTexture, glAttachShader, glBindAttribLocation, glBindBuffer, glBindFramebuffer, glBindRenderbuffer,
    glBindTexture, glBlendColor, glBlendEquation, glBlendEquationSeparate, glBlendFunc, glBlendFuncSeparate,
    glBufferData, glBufferSubData, glCheckFramebufferStatus, glClear, glClearColor, glClearDepthf, glClearStencil,
    glColorMask, glCompileShader, glCompressedTexImage2D, glCompressedTexSubImage2D, glCopyTexImage2D,
    glCopyTexSubImage2D, glCreateProgram, glCreateShader, glCullFace, glDeleteBuffers, glDeleteFramebuffers,
    glDeleteProgram, glDeleteRenderbuffers, glDeleteShader, glDeleteTextures, glDepthFunc, glDepthMask,
    glDepthRangef, glDetachShader, glDisable, glDisableVertexAttribArray, glDrawArrays, glDrawElements, glEnable,
    glEnableVertexAttribArray, glFinish, glFlush, glFramebufferRenderbuffer, glFramebufferTexture2D, glFrontFace,
    glGenBuffers, glGenerateMipmap, glGenFramebuffers, glGenRenderbuffers, glGenTextures, glGetActiveAttrib,
    glGetActiveUniform, glGetAttribLocation, glGetError, glGetFloatv, glGetIntegerv, glGetProgramInfoLog,
    glGetProgramiv, glGetShaderInfoLog, glGetShaderPrecisionFormat, glGetShaderiv, glGetString, glGetUniformLocation,
    glGetUniformfv, glGetUniformiv, glGetVertexAttribfv, glGetVertexAttribiv, glGetTexParameteriv,
    glGetBufferParameteriv, glGetRenderbufferParameteriv, glGetFramebufferAttachmentParameteriv, glHint, glIsEnabled,
    glLineWidth, glLinkProgram, glPixelStorei, glPolygonOffset, glReadPixels, glRenderbufferStorage, glSampleCoverage,
    glScissor, glShaderSource, glStencilFunc, glStencilFuncSeparate, glStencilMask, glStencilMaskSeparate,
    glStencilOp, glStencilOpSeparate, glTexImage2D, glTexParameterf, glTexParameteri, glTexSubImage2D, glUniform1f,
    glUniform2f, glUniform3f, glUniform4f, glUniform1i, glUniform2i, glUniform3i, glUniform4i, glUniform1fv,
    glUniform2fv, glUniform3fv, glUniform4fv, glUniform1iv, glUniform2iv, glUniform3iv, glUniform4iv,
    glUniformMatrix2fv, glUniformMatrix3fv, glUniformMatrix4fv, glUseProgram, glValidateProgram, glVertexAttrib1f,
    glVertexAttrib2f, glVertexAttrib3f, glVertexAttrib4f, glVertexAttribPointer, glViewport, glBindVertexArray,
    glGenVertexArrays, glDeleteVertexArrays, glDrawArraysInstanced, glDrawElementsInstanced, glDrawRangeElements,
    glVertexAttribDivisor, glVertexAttribIPointer, glVertexAttribI4i, glVertexAttribI4ui, glDrawBuffers,
    glReadBuffer, glTexImage3D, glTexSubImage3D, glCompressedTexImage3D, glCopyTexSubImage3D, glTexStorage2D,
    glTexStorage3D, glBlitFramebuffer, glRenderbufferStorageMultisample, glFramebufferTextureLayer,
    glInvalidateFramebuffer, glInvalidateSubFramebuffer, glGetUniformBlockIndex, glUniformBlockBinding,
    glGetActiveUniformBlockiv, glGetActiveUniformBlockName, glGetActiveUniformsiv, glGetUniformIndices,
    glBindBufferBase, glBindBufferRange, glCopyBufferSubData, glMapBufferRange, glUnmapBuffer, glUniform1ui,
    glUniform2ui, glUniform3ui, glUniform4ui, glUniform1uiv, glUniform2uiv, glUniform3uiv, glUniform4uiv,
    glUniformMatrix2x3fv, glUniformMatrix3x2fv, glUniformMatrix2x4fv, glUniformMatrix4x2fv, glUniformMatrix3x4fv,
    glUniformMatrix4x3fv, glClearBufferfv, glClearBufferiv, glClearBufferuiv, glClearBufferfi, glGetFragDataLocation,
    glGenSamplers, glDeleteSamplers, glBindSampler, glSamplerParameteri, glSamplerParameterf, glGenQueries,
    glDeleteQueries, glBeginQuery, glEndQuery, glGetQueryObjectuiv, glFenceSync, glClientWaitSync, glDeleteSync,
    glGenTransformFeedbacks, glDeleteTransformFeedbacks, glBindTransformFeedback, glBeginTransformFeedback,
    glEndTransformFeedback, glTransformFeedbackVaryings, glGetInternalformativ, glGetStringi,
} = stub("not on node");
